import { afterEach, describe, expect, it, vi } from "vitest";

import { createId } from "./id";

const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createId", () => {
  it("uses crypto.randomUUID when it is available", () => {
    vi.stubGlobal("crypto", {
      randomUUID: () => "12345678-1234-4123-8123-123456789abc",
    });

    expect(createId()).toBe("12345678-1234-4123-8123-123456789abc");
  });

  it("builds a UUID v4 from crypto.getRandomValues without randomUUID", () => {
    vi.stubGlobal("crypto", {
      getRandomValues: (target: Uint8Array) => {
        target.set(Uint8Array.from({ length: 16 }, (_, index) => index));
        return target;
      },
    });

    expect(createId()).toBe("00010203-0405-4607-8809-0a0b0c0d0e0f");
  });

  it("falls back to random bytes when Web Crypto is unavailable", () => {
    vi.stubGlobal("crypto", undefined);

    const first = createId();
    const second = createId();

    expect(first).toMatch(UUID_V4);
    expect(second).toMatch(UUID_V4);
    expect(first).not.toBe(second);
  });
});
