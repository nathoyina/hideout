"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { clueHolds, clueYes, describeClue, hexSummary } from "@/game/clues";
import type { ClientAction, GameMode, PlayerColorId, PlayerView } from "@/game/types";
import { PLAYER_COLORS } from "@/game/types";
import { HexBoard } from "./HexBoard";
import { GuideDialog } from "./MapGuide";
import { isMuted, playCube, playDisc, playTurn, playWin, setMuted } from "@/lib/sound";

const SESSION_KEY = "hideout-session";

type Session = { code: string; token: string };

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const body = (await response.json()) as T & { error?: string };
  if (!response.ok) throw new Error(body.error || "Request failed");
  return body;
}

function readStored(store: Storage): Session | null {
  try {
    const raw = store.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

function loadSession(): Session | null {
  return readStored(sessionStorage) ?? readStored(localStorage);
}

function saveSession(session: Session | null) {
  if (!session) {
    sessionStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(SESSION_KEY);
    return;
  }
  const raw = JSON.stringify(session);
  sessionStorage.setItem(SESSION_KEY, raw);
  localStorage.setItem(SESSION_KEY, raw);
}

export function GameApp() {
  const [nickname, setNickname] = useState("");
  const [codeInput, setCodeInput] = useState("");
  const [mode, setMode] = useState<GameMode>("normal");
  const [session, setSession] = useState<Session | null>(null);
  const [resume, setResume] = useState<Session | null>(null);
  const [view, setView] = useState<PlayerView | null>(null);
  const [error, setError] = useState("");
  const [howto, setHowto] = useState(false);
  const [guide, setGuide] = useState(false);
  const [shadeOn, setShadeOn] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [intent, setIntent] = useState<"ask" | "search" | null>(null);
  const [askTarget, setAskTarget] = useState<string | null>(null);
  const [pendingSearch, setPendingSearch] = useState<number | null>(null);
  const [muted, setMutedState] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState<"create" | "join" | "watch" | null>(null);
  const prev = useRef<PlayerView | null>(null);
  const copiedTimer = useRef<number | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const room = params.get("room")?.toUpperCase() ?? "";
    if (room) setCodeInput(room);
    const stored = loadSession();
    if (stored && room && stored.code !== room) setResume(stored);
    else if (stored && room && stored.code === room && !sessionStorage.getItem(SESSION_KEY)) setResume(stored);
    else if (stored) setSession(stored);
    setMutedState(localStorage.getItem("hideout-muted") === "1");
    setShadeOn(sessionStorage.getItem("hideout-shade") !== "0");
  }, []);

  useEffect(() => {
    setMuted(muted);
    localStorage.setItem("hideout-muted", muted ? "1" : "0");
  }, [muted]);

  useEffect(() => {
    if (!session) return;
    let stop = false;
    async function pull() {
      try {
        const data = await api<{ view: PlayerView }>(`/api/rooms/${session!.code}?token=${encodeURIComponent(session!.token)}`);
        if (!stop) {
          setView(data.view);
        }
      } catch (err) {
        if (!stop) setError(err instanceof Error ? err.message : "Could not reach the room");
      }
    }
    pull();
    const timer = setInterval(pull, 800);
    return () => {
      stop = true;
      clearInterval(timer);
    };
  }, [session]);

  useEffect(() => {
    const before = prev.current;
    prev.current = view;
    if (!before || !view) return;
    const beforePieces = Object.keys(before.cubes).length + Object.values(before.discs).flat().length;
    const afterPieces = Object.keys(view.cubes).length + Object.values(view.discs).flat().length;
    if (afterPieces > beforePieces) {
      const cubeGrew = Object.keys(view.cubes).length > Object.keys(before.cubes).length;
      if (cubeGrew) playCube();
      else playDisc();
    }
    if (view.phase === "finished" && before.phase !== "finished") playWin();
    else if (view.turnPlayerId === view.you.id && before.turnPlayerId !== view.you.id) playTurn();
  }, [view]);

  const shade = useMemo(() => {
    if (!shadeOn || !view?.map || !view.you.clue) return null;
    const allowed = clueYes(view.map, view.you.clue);
    const ruledOut = new Set<number>();
    for (const hex of view.map.hexes) {
      if (!allowed.has(hex.id)) ruledOut.add(hex.id);
    }
    return ruledOut;
  }, [shadeOn, view]);

  const myTurn = Boolean(view && view.turnPlayerId === view.you.id && !view.you.spectator);

  const highlight = useMemo(() => {
    if (!view?.map || !view.you.clue || view.you.spectator) return null;
    const placing =
      (view.phase === "setup" && view.turnPlayerId === view.you.id) ||
      (view.phase === "penalty" && view.penaltyPlayerId === view.you.id);
    if (!placing) return null;
    const open = new Set<number>();
    for (const hex of view.map.hexes) {
      if (view.cubes[hex.id]) continue;
      if ((view.discs[hex.id] ?? []).includes(view.you.id)) continue;
      if (!clueHolds(view.map, view.you.clue, hex.id)) open.add(hex.id);
    }
    return open;
  }, [view]);

  useEffect(() => {
    return () => {
      if (copiedTimer.current !== null) window.clearTimeout(copiedTimer.current);
    };
  }, []);

  async function copyInvite(link: string) {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      if (copiedTimer.current !== null) window.clearTimeout(copiedTimer.current);
      copiedTimer.current = window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Could not copy the invite link");
    }
  }

  async function create() {
    setError("");
    setBusy("create");
    try {
      const data = await api<{ token: string; view: PlayerView }>("/api/rooms", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ nickname, mode }),
      });
      const next = { code: data.view.code, token: data.token };
      saveSession(next);
      setSession(next);
      setResume(null);
      setView(data.view);
      window.history.replaceState(null, "", `/?room=${data.view.code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create a room");
    } finally {
      setBusy(null);
    }
  }

  async function join(spectator = false) {
    setError("");
    setBusy(spectator ? "watch" : "join");
    try {
      const code = codeInput.trim().toUpperCase();
      const data = await api<{ token: string; view: PlayerView }>(`/api/rooms/${code}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ nickname, spectator }),
      });
      const next = { code: data.view.code, token: data.token };
      saveSession(next);
      setSession(next);
      setResume(null);
      setView(data.view);
      window.history.replaceState(null, "", `/?room=${data.view.code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join");
    } finally {
      setBusy(null);
    }
  }

  async function act(action: ClientAction) {
    if (!session) return;
    setError("");
    try {
      const data = await api<{ view: PlayerView }>(`/api/rooms/${session.code}/action`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token: session.token, action }),
      });
      setView(data.view);
      setIntent(null);
      setAskTarget(null);
      setPendingSearch(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "That move was refused");
    }
  }

  function leave() {
    saveSession(null);
    setSession(null);
    setView(null);
    window.history.replaceState(null, "", "/");
  }

  function onSelect(hexId: number) {
    if (!view?.map) return;
    setSelected(hexId);
    if (view.you.spectator) return;
    if (view.phase === "setup" && myTurn) {
      if (highlight && !highlight.has(hexId)) {
        setError("Place your cube on a highlighted space your clue rules out.");
        return;
      }
      void act({ type: "setupCube", hexId });
      return;
    }
    if (view.phase === "penalty" && view.penaltyPlayerId === view.you.id) {
      if (highlight && !highlight.has(hexId)) {
        setError("Place your cube on a highlighted space your clue rules out.");
        return;
      }
      void act({ type: "penaltyCube", hexId });
      return;
    }
    if (view.phase !== "play" || !myTurn) return;
    if (pendingSearch !== null) {
      void act({ type: "search", hexId: pendingSearch, discHexId: hexId });
      return;
    }
    if (intent === "search") {
      const already = (view.discs[hexId] ?? []).includes(view.you.id);
      if (already) {
        setPendingSearch(hexId);
        return;
      }
      void act({ type: "search", hexId });
      return;
    }
    if (intent === "ask" && askTarget) {
      void act({ type: "question", hexId, targetId: askTarget });
    }
  }

  if (!session || !view) {
    return (
      <main className="shell home">
        <header className="hero">
          <p className="eyebrow">3–5 players · hidden clues</p>
          <h1>Hideout</h1>
          <p className="lede">
            Each seeker holds one secret about where the creature dens. Ask, mark, and search the shared map until one
            space is left.
          </p>
        </header>
        <section className="card">
          <label>
            Nickname
            <input value={nickname} maxLength={18} onChange={(e) => setNickname(e.target.value)} placeholder="Your name" />
          </label>
          <div className="row">
            <button type="button" className={mode === "normal" ? "chip on" : "chip"} onClick={() => setMode("normal")}>
              Normal
            </button>
            <button type="button" className={mode === "advanced" ? "chip on" : "chip"} onClick={() => setMode("advanced")}>
              Advanced
            </button>
          </div>
          <button type="button" className="primary" onClick={create} disabled={busy !== null}>
            {busy === "create" ? "Creating…" : "Create a room"}
          </button>
          <label>
            Room code
            <input
              value={codeInput}
              maxLength={4}
              onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
              placeholder="ABCD"
            />
          </label>
          <div className="row">
            <button type="button" onClick={() => join(false)} disabled={busy !== null}>
              {busy === "join" ? "Joining…" : "Join"}
            </button>
            <button type="button" className="ghost" onClick={() => join(true)} disabled={busy !== null}>
              {busy === "watch" ? "Watching…" : "Watch"}
            </button>
          </div>
          {resume && (
            <button
              type="button"
              onClick={() => {
                saveSession(resume);
                setSession(resume);
                setResume(null);
              }}
            >
              Resume room {resume.code}
            </button>
          )}
          <button type="button" className="ghost" onClick={() => setHowto(true)}>
            How to play
          </button>
          <button type="button" className="ghost" onClick={() => setGuide(true)}>
            Map guide
          </button>
          {error && <p className="error">{error}</p>}
          {session && !view && <p className="muted">Rejoining {session.code}…</p>}
        </section>
        {howto && <HowTo onClose={() => setHowto(false)} />}
        {guide && <GuideDialog onClose={() => setGuide(false)} />}
      </main>
    );
  }

  const seated = view.players.filter((p) => !p.spectator);
  const turnName = view.players.find((p) => p.id === view.turnPlayerId)?.nickname;
  const selectedHex = selected !== null ? view.map?.hexes[selected] : null;
  const share = typeof window !== "undefined" ? `${window.location.origin}/?room=${view.code}` : "";

  return (
    <main className="shell game">
      <header className="topbar">
        <div>
          <strong>Hideout</strong>
          <span className="code">{view.code}</span>
        </div>
        <div className="top-actions">
          <button type="button" className="ghost" onClick={() => setMutedState((m) => !m)}>
            {muted || isMuted() ? "Sound off" : "Sound on"}
          </button>
          <button type="button" className="ghost" onClick={() => setHowto(true)}>
            Rules
          </button>
          <button type="button" className="ghost" onClick={() => setGuide(true)}>
            Guide
          </button>
          <button type="button" className="ghost" onClick={leave}>
            Leave
          </button>
        </div>
      </header>

      {view.phase === "lobby" ? (
        <section className="card lobby">
          <h2>Room {view.code}</h2>
          <p className="muted">Share this link so friends can join.</p>
          <button type="button" className={copied ? "copied" : undefined} onClick={() => void copyInvite(share)}>
            {copied ? "Copied" : "Copy invite link"}
          </button>
          {view.you.id === view.players.find((p) => p.isHost)?.id && (
            <div className="row">
              <button type="button" className={view.mode === "normal" ? "chip on" : "chip"} onClick={() => act({ type: "mode", mode: "normal" })}>
                Normal
              </button>
              <button
                type="button"
                className={view.mode === "advanced" ? "chip on" : "chip"}
                onClick={() => act({ type: "mode", mode: "advanced" })}
              >
                Advanced
              </button>
            </div>
          )}
          <ul className="seat-list">
            {view.players.map((player) => (
              <li key={player.id}>
                <span className="swatch" style={{ background: PLAYER_COLORS.find((c) => c.id === player.color)?.hex }} />
                <span>
                  {player.nickname}
                  {player.isHost ? " · host" : ""}
                  {player.spectator ? " · watching" : ""}
                  {player.id === view.you.id ? " · you" : ""}
                </span>
                <span>{player.spectator ? "" : player.ready ? "Ready" : "Waiting"}</span>
              </li>
            ))}
          </ul>
          {!view.you.spectator && (
            <div className="row wrap">
              {PLAYER_COLORS.map((color) => (
                <button
                  key={color.id}
                  type="button"
                  className="swatch-btn"
                  style={{ background: color.hex }}
                  aria-label={color.label}
                  onClick={() => act({ type: "color", color: color.id as PlayerColorId })}
                />
              ))}
            </div>
          )}
          {!view.you.spectator && (
            <button
              type="button"
              className="primary"
              onClick={() => act({ type: "ready", ready: !view.players.find((p) => p.id === view.you.id)?.ready })}
            >
              {view.players.find((p) => p.id === view.you.id)?.ready ? "Not ready" : "Ready"}
            </button>
          )}
          {view.players.find((p) => p.id === view.you.id)?.isHost && (
            <button
              type="button"
              className="primary"
              onClick={() => act({ type: "start" })}
              disabled={seated.length < 3 || seated.some((p) => !p.ready)}
            >
              Start search
            </button>
          )}
          <p className="muted">{seated.length} of 3–5 seekers seated.</p>
          <p className="muted">
            {seated.length < 3
              ? `Need ${3 - seated.length} more ${3 - seated.length === 1 ? "seeker" : "seekers"} before the search can start.`
              : seated.some((p) => !p.ready)
                ? "Everyone taps Ready. Then the host starts the search."
                : view.players.find((p) => p.id === view.you.id)?.isHost
                  ? "Everyone is ready. Start the search to deal clues and open the map."
                  : "Everyone is ready. Waiting for the host to start the search."}
          </p>
          <p className="muted">First move after the start: each seeker places two cubes on spaces their own clue rules out.</p>
          {error && <p className="error">{error}</p>}
        </section>
      ) : (
        <>
          <div className="status">
            {view.phase === "finished"
              ? `${view.players.find((p) => p.id === view.winnerId)?.nickname ?? "Someone"} found the hideout.`
              : view.phase === "setup"
                ? myTurn
                  ? `Your turn: place an opening cube (${view.setupPlaced}/${view.setupNeeded}).`
                  : `${turnName ?? "Someone"} places an opening cube (${view.setupPlaced}/${view.setupNeeded}).`
                : view.phase === "penalty"
                  ? view.penaltyPlayerId === view.you.id
                    ? "Your turn: place a cube on a space your clue rules out."
                    : `${turnName ?? "Someone"} must place a cube.`
                  : myTurn
                    ? "Your turn — ask or search."
                    : `${turnName ?? "Someone"} is thinking.`}
          </div>
          {view.map && (
            <HexBoard
              map={view.map}
              cubes={view.cubes}
              discs={view.discs}
              players={view.players}
              selected={selected}
              shade={shade}
              highlight={highlight}
              habitatId={view.reveal?.habitatId ?? null}
              onSelect={onSelect}
            />
          )}
          <section className="dock">
            <p className="hexinfo">
              {selectedHex
                ? hexSummary(selectedHex)
                : view.phase === "setup" && myTurn
                  ? "Tap a glowing space to place your cube."
                  : view.phase === "penalty" && view.penaltyPlayerId === view.you.id
                    ? "Tap a glowing space to place the cube you owe."
                    : myTurn && view.phase === "play"
                      ? "Choose Ask or Search, then tap a space."
                      : "Tap a space to read it."}
            </p>
            {view.you.clue && (
              <div className="clue">
                <div className="clue-head">
                  <strong>Your clue</strong>
                  <button
                    type="button"
                    className="chip"
                    onClick={() =>
                      setShadeOn((v) => {
                        sessionStorage.setItem("hideout-shade", v ? "0" : "1");
                        return !v;
                      })
                    }
                  >
                    {shadeOn ? "Hide shading" : "Shade ruled-out spaces"}
                  </button>
                </div>
                <p className="clue-main">{describeClue(view.you.clue)}</p>
                {shadeOn && <p className="muted">Shaded spaces are the ones your clue rules out.</p>}
              </div>
            )}
            {view.you.spectator && <p className="muted">You are watching. Clues stay hidden until the end.</p>}
            {myTurn && view.phase === "play" && (
              <div className="row wrap">
                <button
                  type="button"
                  className={intent === "ask" ? "chip on" : "chip"}
                  onClick={() => {
                    setIntent("ask");
                    setPendingSearch(null);
                  }}
                >
                  Ask
                </button>
                <button
                  type="button"
                  className={intent === "search" ? "chip on" : "chip"}
                  onClick={() => {
                    setIntent("search");
                    setAskTarget(null);
                  }}
                >
                  Search
                </button>
              </div>
            )}
            {intent === "ask" && myTurn && (
              <div className="row wrap">
                {seated
                  .filter((p) => p.id !== view.you.id)
                  .map((player) => (
                    <button
                      key={player.id}
                      type="button"
                      className={askTarget === player.id ? "chip on" : "chip"}
                      onClick={() => setAskTarget(player.id)}
                    >
                      Ask {player.nickname}
                    </button>
                  ))}
                <p className="muted">Then tap a space with no cube.</p>
              </div>
            )}
            {intent === "search" && myTurn && <p className="muted">Tap a space your clue allows.</p>}
            {pendingSearch !== null && <p className="muted">You already have a disc there. Tap another space for the new disc.</p>}
            {view.phase === "setup" && myTurn && (
              <p className="hint">
                First move: tap one of the glowing spaces. Those are spaces your clue rules out. You place two cubes, then the next seeker does the same.
              </p>
            )}
            {view.phase === "setup" && !myTurn && !view.you.spectator && (
              <p className="muted">Wait for your turn. When it is yours, tap a glowing space your clue rules out.</p>
            )}
            {view.phase === "penalty" && view.penaltyPlayerId === view.you.id && (
              <p className="hint">Place a cube on a glowing space your clue rules out.</p>
            )}
            {myTurn && view.phase === "play" && !intent && (
              <p className="hint">Your turn: tap Ask and choose a seeker, or tap Search and pick a space your clue allows.</p>
            )}
            {error && <p className="error">{error}</p>}
            {view.reveal && (
              <section className="card reveal">
                <h2>The hideout</h2>
                <p>Every clue, now in the open:</p>
                <ul>
                  {view.reveal.clues.map((clue) => (
                    <li key={clue.playerId}>
                      <strong>{clue.nickname}.</strong> {clue.clueText}
                    </li>
                  ))}
                </ul>
                <button type="button" className="primary" onClick={leave}>
                  Back to home
                </button>
              </section>
            )}
            {view.log.length > 0 && (
              <section className="timeline" aria-label="Move timeline">
                <p className="timeline-kicker">Latest move:</p>
                <p className="timeline-latest">{view.log[view.log.length - 1].text}</p>
                {view.log.length > 1 && (
                  <ol className="timeline-list">
                    {view.log
                      .slice(0, -1)
                      .reverse()
                      .map((entry) => (
                        <li key={entry.id}>{entry.text}</li>
                      ))}
                  </ol>
                )}
              </section>
            )}
          </section>
        </>
      )}
      {howto && <HowTo onClose={() => setHowto(false)} />}
      {guide && <GuideDialog onClose={() => setGuide(false)} />}
    </main>
  );
}

function HowTo({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="howto-title" onClick={onClose}>
      <div className="card" onClick={(event) => event.stopPropagation()}>
        <div className="modal-head">
          <h2 id="howto-title">How to play</h2>
          <button type="button" className="modal-x" aria-label="Close rules" onClick={onClose}>
            ×
          </button>
        </div>
        <p>Hideout is for 3 to 5 seekers. The map is six tiles of forest, desert, water, mountain, and swamp, with bear and cougar ranges and a few standing stones and abandoned shacks.</p>
        <p>Each seeker gets one private clue. Together the clues name exactly one space: the hideout. No single clue, and no smaller group of clues, is enough on its own.</p>
        <p>A disc means “this space could still be the hideout, by my clue.” A cube means “my clue rules this space out.” Only one cube fits on a space. You cannot ask about, search, or mark a space that already has a cube.</p>
        <p>At the start, each seeker places two cubes on spaces their own clue rules out.</p>
        <p>On your turn, either ask one other seeker about any open space, or search a space your own clue allows. Answers are marked automatically and honestly.</p>
        <p>If your question or search makes someone place a cube, you must place one of your own cubes too. A search wins only when every other seeker can mark the space with a disc.</p>
        <p>Normal mode uses positive clues and three colours of each structure: white, green, and blue. Advanced mode adds “the hideout is not…” clues and a fourth structure colour, black.</p>
        <p>Shade ruled-out spaces to dim the spaces your clue says cannot be the hideout.</p>
        <p>Open Map guide for pictures of each sign: a dark purple hex is swamp, a dashed outline is bear territory, an upright block is a standing stone, and a triangle is an abandoned shack.</p>
        <button type="button" className="primary" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}
