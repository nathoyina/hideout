import { describe, expect, it } from "vitest";
import { matchEtag } from "../src/lib/blob-etag";

describe("matchEtag", () => {
  it("strips a weak ETag prefix so conditional writes can match", () => {
    expect(matchEtag('W/"dcc2844b45e4cd5c0e4abbf159460160"')).toBe('"dcc2844b45e4cd5c0e4abbf159460160"');
    expect(matchEtag('"dcc2844b45e4cd5c0e4abbf159460160"')).toBe('"dcc2844b45e4cd5c0e4abbf159460160"');
  });
});
