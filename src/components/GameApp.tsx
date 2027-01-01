"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { clueHolds, clueYes, describeClue, hexSummary } from "@/game/clues";
import type { ClientAction, GameMode, PlayerView } from "@/game/types";
import { PLAYER_COLORS } from "@/game/types";
import { Button, ButtonGroup, ButtonStack, Choice, Dialog, SwatchButton } from "@/design/ui";
import { ExampleBoard } from "./ExampleBoard";
import { HexBoard } from "./HexBoard";
import { ClueListDialog } from "./ClueList";
import { GuideDialog } from "./MapGuide";
import { isMuted, playCube, playDisc, playTurn, playWin, setMuted } from "@/lib/sound";

const SESSION_KEY = "hideout-session";

const MODES: { value: GameMode; label: string }[] = [
  { value: "normal", label: "Normal" },
  { value: "advanced", label: "Advanced" },
];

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

/** A slow poll can arrive after a newer move. Keep the newer room state. */
function newerView(current: PlayerView | null, incoming: PlayerView): PlayerView {
  if (current && current.code === incoming.code && incoming.version < current.version) return current;
  return incoming;
}

export function GameApp() {
  const [nickname, setNickname] = useState("");
  const [codeInput, setCodeInput] = useState("");
  const [mode, setMode] = useState<GameMode>("normal");
  const [session, setSession] = useState<Session | null>(null);
  const [invited, setInvited] = useState(false);
  const [resume, setResume] = useState<Session | null>(null);
  const [view, setView] = useState<PlayerView | null>(null);
  const [error, setError] = useState("");
  const [howto, setHowto] = useState(false);
  const [guide, setGuide] = useState(false);
  const [clueList, setClueList] = useState(false);
  const [shadeOn, setShadeOn] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [intent, setIntent] = useState<"ask" | "search" | null>(null);
  const [askTarget, setAskTarget] = useState<string | null>(null);
  const [pendingSearch, setPendingSearch] = useState<number | null>(null);
  const [muted, setMutedState] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState<"create" | "robots" | "join" | "watch" | null>(null);
  const prev = useRef<PlayerView | null>(null);
  const sending = useRef(false);
  const copiedTimer = useRef<number | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const room = params.get("room")?.toUpperCase() ?? "";
    if (room) {
      setCodeInput(room);
      setInvited(true);
    }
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
        if (!stop) setView((current) => newerView(current, data.view));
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

  useEffect(() => {
    if (view?.phase !== "lobby") return;
    setSelected(null);
    setIntent(null);
    setAskTarget(null);
    setPendingSearch(null);
  }, [view?.phase]);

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

  async function create(robots = false) {
    setError("");
    setBusy(robots ? "robots" : "create");
    try {
      const data = await api<{ token: string; view: PlayerView }>("/api/rooms", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ nickname, mode, robots }),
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
    if (!session || sending.current) return;
    sending.current = true;
    setError("");
    try {
      const data = await api<{ view: PlayerView }>(`/api/rooms/${session.code}/action`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token: session.token, action }),
      });
      setView((current) => newerView(current, data.view));
      setIntent(null);
      setAskTarget(null);
      setPendingSearch(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "That move was refused");
    } finally {
      sending.current = false;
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

  const nicknameField = (
    <label className="field">
      Nickname
      <input
        className="input"
        value={nickname}
        maxLength={18}
        onChange={(e) => setNickname(e.target.value)}
        placeholder="Your name"
      />
    </label>
  );

  const createForm = (
    <div className="stack">
      {!invited && nicknameField}
      <Choice label="Game mode" value={mode} options={MODES} onChange={setMode} />
      <Button variant={invited ? "secondary" : "primary"} block onClick={() => void create()} disabled={busy !== null}>
        {busy === "create" ? "Creating…" : "Create a room"}
      </Button>
      <Button block onClick={() => void create(true)} disabled={busy !== null}>
        {busy === "robots" ? "Setting up…" : "Play with robots"}
      </Button>
      <p className="muted">Play with robots seats two robots with you. The host can add more, up to five seekers.</p>
    </div>
  );

  const joinForm = (
    <div className="stack">
      {invited && nicknameField}
      <label className="field">
        Room code
        <input
          className="input"
          value={codeInput}
          maxLength={4}
          onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
          placeholder="ABCD"
        />
      </label>
      <ButtonGroup fill>
        <Button variant={invited ? "primary" : "secondary"} onClick={() => join(false)} disabled={busy !== null}>
          {busy === "join" ? "Joining…" : "Join"}
        </Button>
        <Button variant="ghost" onClick={() => join(true)} disabled={busy !== null}>
          {busy === "watch" ? "Watching…" : "Watch"}
        </Button>
      </ButtonGroup>
      {resume && (
        <Button
          block
          onClick={() => {
            saveSession(resume);
            setSession(resume);
            setResume(null);
          }}
        >
          Resume room {resume.code}
        </Button>
      )}
    </div>
  );

  if (!session || !view) {
    return (
      <main className={invited ? "page home home-invited" : "page home"}>
        <header className="hero">
          <p className="eyebrow">3–5 players · hidden clues</p>
          <h1>Hideout</h1>
          <p className="muted">
            Each seeker holds one secret about where the creature dens on Singapore island. Ask, mark, and search the
            shared map until one space is left.
          </p>
        </header>
        <ExampleBoard />
        <section className="card stack-section">
          {invited ? joinForm : createForm}
          <hr className="divider" />
          {invited ? createForm : joinForm}
          {error && <p className="error" role="alert">{error}</p>}
          {session && !view && <p className="muted">Rejoining {session.code}…</p>}
        </section>
        <ButtonGroup fill>
          <Button variant="ghost" onClick={() => setHowto(true)}>
            How to play
          </Button>
          <Button variant="ghost" onClick={() => setGuide(true)}>
            Map guide
          </Button>
          <Button variant="ghost" onClick={() => setClueList(true)}>
            Clues
          </Button>
        </ButtonGroup>
        {howto && <HowTo onClose={() => setHowto(false)} />}
        {guide && <GuideDialog onClose={() => setGuide(false)} />}
        {clueList && <ClueListDialog mode={mode} onClose={() => setClueList(false)} />}
      </main>
    );
  }

  const me = view.players.find((p) => p.id === view.you.id);
  const seated = view.players.filter((p) => !p.spectator);
  const activeId =
    view.phase === "finished" ? null : view.phase === "penalty" ? view.penaltyPlayerId : view.turnPlayerId;
  const turnName = view.players.find((p) => p.id === view.turnPlayerId)?.nickname;
  const selectedHex = selected !== null ? view.map?.hexes[selected] : null;
  const share = typeof window !== "undefined" ? `${window.location.origin}/?room=${view.code}` : "";

  return (
    <main className={view.phase === "lobby" ? "game-lobby" : "game"}>
      <header className="topbar">
        <div>
          <strong>Hideout</strong>
          <span className="code">{view.code}</span>
        </div>
        {view.phase !== "lobby" && (
          <PlayerKey players={seated} youId={view.you.id} activeId={activeId} />
        )}
        <ButtonGroup label="Game menu">
          <Button size="sm" variant="ghost" onClick={() => setMutedState((m) => !m)}>
            {muted || isMuted() ? "Sound off" : "Sound on"}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setHowto(true)}>
            Rules
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setGuide(true)}>
            Guide
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setClueList(true)}>
            Clues
          </Button>
          <Button size="sm" variant="ghost" onClick={leave}>
            Leave
          </Button>
        </ButtonGroup>
      </header>

      {view.phase === "lobby" ? (
        <section className="card lobby">
          <div className="stack">
            <div>
              <h2>Room {view.code}</h2>
              <p className="muted">Share this link so friends can join.</p>
            </div>
            <Button block done={copied} onClick={() => void copyInvite(share)}>
              {copied ? "Copied" : "Copy invite link"}
            </Button>
            {me?.isHost && (
              <Choice label="Game mode" value={view.mode} options={MODES} onChange={(next) => void act({ type: "mode", mode: next })} />
            )}
          </div>
          <div className="stack">
            <ul className="seat-list">
              {view.players.map((player) => (
                <li key={player.id}>
                  <span className="swatch" style={{ background: PLAYER_COLORS.find((c) => c.id === player.color)?.hex }} />
                  <span>
                    {player.nickname}
                    {player.robot ? " · robot" : ""}
                    {player.isHost ? " · host" : ""}
                    {player.spectator ? " · watching" : ""}
                    {player.id === view.you.id ? " · you" : ""}
                  </span>
                  {player.robot && me?.isHost ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => void act({ type: "removeRobot", playerId: player.id })}
                    >
                      Remove
                    </Button>
                  ) : (
                    <span className="seat-state">{player.spectator ? "" : player.ready ? "Ready" : "Waiting"}</span>
                  )}
                </li>
              ))}
            </ul>
            {!view.you.spectator && (
              <ButtonGroup label="Your color">
                {PLAYER_COLORS.map((color) => (
                  <SwatchButton
                    key={color.id}
                    color={color.hex}
                    label={color.label}
                    pressed={me?.color === color.id}
                    onClick={() => void act({ type: "color", color: color.id })}
                  />
                ))}
              </ButtonGroup>
            )}
          </div>
          <div className="stack">
            {!view.you.spectator && (
              <ButtonStack>
                <Button
                  block
                  variant={me?.ready ? "secondary" : "primary"}
                  onClick={() => act({ type: "ready", ready: !me?.ready })}
                >
                  {me?.ready ? "Not ready" : "Ready"}
                </Button>
                {me?.isHost && (
                  <Button
                    block
                    variant={me.ready ? "primary" : "secondary"}
                    onClick={() => act({ type: "start" })}
                    disabled={seated.length < 3 || seated.some((p) => !p.ready)}
                  >
                    Start search
                  </Button>
                )}
              </ButtonStack>
            )}
            {me?.isHost && !view.you.spectator && seated.length < 5 && (
              <Button block onClick={() => void act({ type: "addRobot" })}>
                Add a robot
              </Button>
            )}
            <p className="muted">{seated.length} of 3–5 seekers seated.</p>
            <p className="muted">
              {seated.length < 3
                ? `Need ${3 - seated.length} more ${3 - seated.length === 1 ? "seeker" : "seekers"} before the search can start.`
                : seated.some((p) => !p.ready)
                  ? "Everyone taps Ready. Then the host starts the search."
                  : me?.isHost
                    ? "Everyone is ready. Start the search to deal clues and open the map."
                    : "Everyone is ready. Waiting for the host to start the search."}
            </p>
            <p className="muted">First move after the start: each seeker places two cubes on spaces their own clue rules out, one per turn.</p>
            {error && <p className="error" role="alert">{error}</p>}
          </div>
        </section>
      ) : (
        <>
          <div className="status" role="status">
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
            {view.phase === "finished" && (
              <div className="finished-actions">
                {view.you.spectator ? (
                  <p className="muted">Waiting for a seeker to start another search.</p>
                ) : (
                  <Button variant="primary" block onClick={() => void act({ type: "rematch" })}>
                    Play again
                  </Button>
                )}
                <Button block onClick={leave}>
                  Back to home
                </Button>
              </div>
            )}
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
            <p>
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
                  <Button
                    size="sm"
                    onClick={() =>
                      setShadeOn((v) => {
                        sessionStorage.setItem("hideout-shade", v ? "0" : "1");
                        return !v;
                      })
                    }
                  >
                    {shadeOn ? "Hide shading" : "Shade ruled-out spaces"}
                  </Button>
                </div>
                <p className="clue-main">{describeClue(view.you.clue)}</p>
                {shadeOn && <p className="muted">Shaded spaces are the ones your clue rules out.</p>}
              </div>
            )}
            {view.you.spectator && <p className="muted">You are watching. Clues stay hidden until the end.</p>}
            {myTurn && view.phase === "play" && (
              <Choice
                label="Your move"
                value={intent}
                options={[
                  { value: "ask", label: "Ask" },
                  { value: "search", label: "Search" },
                ]}
                onChange={(next) => {
                  setIntent(next);
                  setPendingSearch(null);
                  setAskTarget(null);
                }}
              />
            )}
            {intent === "ask" && myTurn && (
              <div className="stack">
                <ButtonGroup label="Who to ask">
                  {seated
                    .filter((p) => p.id !== view.you.id)
                    .map((player) => (
                      <Button key={player.id} pressed={askTarget === player.id} onClick={() => setAskTarget(player.id)}>
                        <span className="swatch swatch-sm" style={{ background: PLAYER_COLORS.find((c) => c.id === player.color)?.hex }} />
                        Ask {player.nickname}
                      </Button>
                    ))}
                </ButtonGroup>
                <p className="muted">Then tap a space with no cube.</p>
              </div>
            )}
            {intent === "search" && myTurn && <p className="muted">Tap a space your clue allows.</p>}
            {pendingSearch !== null && <p className="muted">You already have a disc there. Tap another space for the new disc.</p>}
            {view.phase === "setup" && myTurn && (
              <p className="hint">
                First move: tap one of the glowing spaces. Those are spaces your clue rules out. Place one cube, then the turn passes. Everyone places two in all.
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
            {error && <p className="error" role="alert">{error}</p>}
            {view.reveal && (
              <section className="card">
                <h2>The hideout</h2>
                <p>Every clue, now in the open:</p>
                <ul className="stack">
                  {view.reveal.clues.map((clue) => (
                    <li key={clue.playerId}>
                      <strong>{clue.nickname}.</strong> {clue.clueText}
                    </li>
                  ))}
                </ul>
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
      {clueList && <ClueListDialog mode={view.mode} onClose={() => setClueList(false)} />}
    </main>
  );
}

/** Which color belongs to which player. The outlined one is up now. */
function PlayerKey({
  players,
  youId,
  activeId,
}: {
  players: PlayerView["players"];
  youId: string;
  activeId: string | null;
}) {
  return (
    <ul className="player-key" aria-label="Player colors">
      {players.map((player) => (
        <li key={player.id} aria-current={player.id === activeId || undefined}>
          <span className="swatch swatch-sm" style={{ background: PLAYER_COLORS.find((c) => c.id === player.color)?.hex }} />
          <span className="player-name">{player.nickname}</span>
          {player.id === youId && <span className="muted">you</span>}
          {player.robot && <span className="muted">robot</span>}
        </li>
      ))}
    </ul>
  );
}

function HowTo({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="How to play" closeLabel="Close rules" onClose={onClose}>
      <p>Hideout is for 3 to 5 seekers. The map is Singapore island, drawn as six tiles of rainforest, coast, reservoir, hill, and mangrove, with otter and macaque ranges and a few HDB blocks and shophouses.</p>
      <p>Each seeker gets one private clue. Together the clues name exactly one space: the hideout. No single clue, and no smaller group of clues, is enough on its own.</p>
      <p>A disc means “this space could still be the hideout, by my clue.” A cube means “my clue rules this space out.” Only one cube fits on a space. You cannot ask about, search, or mark a space that already has a cube.</p>
      <p>At the start, each seeker places two cubes on spaces their own clue rules out, one per turn.</p>
      <p>On your turn, either ask one other seeker about any open space, or search a space your own clue allows. Answers are marked automatically and honestly.</p>
      <p>Play with robots starts a room with two robots. They place pieces, ask, and search by themselves, and they only know their own clue. The host can add or remove robots before the search starts.</p>
      <p>After someone finds the hideout, any seeker can tap Play again. The same room returns to the lobby so everyone can ready up for another search.</p>
      <p>If your question or search makes someone place a cube, you must place one of your own cubes too. A search wins only when every other seeker can mark the space with a disc.</p>
      <p>Normal mode uses positive clues and three colours of each building: white, green, and blue. Advanced mode adds “the hideout is not…” clues and a fourth building colour, black.</p>
      <p>Open Clues for every clue a seeker could be holding, grouped by type.</p>
      <p>Shade ruled-out spaces to dim the spaces your clue says cannot be the hideout.</p>
      <p>Open Map guide for pictures of each sign: a muted green hex is mangrove, a dashed outline is otter territory, a tall stacked block is an HDB, and a two-storey house with a pitched roof is a shophouse.</p>
      <p>Drag to move the map and scroll or pinch to zoom. To turn it, drag with the right mouse button or twist with two fingers. Top view looks straight down, and Fit brings the whole map back.</p>
    </Dialog>
  );
}
