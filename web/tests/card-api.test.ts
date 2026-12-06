import { describe, expect, it } from "bun:test";
import { GET as getPersonCard } from "../src/app/api/card/[slug]/route";
import { GET as getClaimCard } from "../src/app/api/card/claim/[id]/route";
import {
  computeSubjectRank,
  stripEvidenceTags,
} from "../src/app/api/card/shared";
import { getAllSubjects } from "../src/lib/subjects";

function hasPngSignature(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  );
}

describe("share card helpers", () => {
  it("computes deterministic rank across scored subjects", () => {
    const subjects = getAllSubjects();
    const elon = subjects.find((s) => s.slug === "elon-musk")!;
    const dario = subjects.find((s) => s.slug === "dario-amodei")!;
    const elonRank = computeSubjectRank(subjects, elon.id);
    const darioRank = computeSubjectRank(subjects, dario.id);
    expect(elonRank).not.toBeNull();
    expect(darioRank).not.toBeNull();
    expect(elonRank!.rank).toBe(elonRank!.total);
    expect(darioRank!.rank).toBeLessThan(elonRank!.rank);
  });

  it("strips evidence citation tags cleanly without leaving stray spaces", () => {
    expect(
      stripEvidenceTags("Revenue rose 40% in 2022 (E1). Independent coverage confirmed this [E2, E3].")
    ).toBe("Revenue rose 40% in 2022. Independent coverage confirmed this.");
  });
});

describe("share card API routes", () => {
  it("renders a PNG with CORS headers for /api/card/[slug]", async () => {
    const res = await getPersonCard(
      new Request("http://localhost/api/card/elon-musk"),
      { params: Promise.resolve({ slug: "elon-musk" }) }
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("image/png");
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect(hasPngSignature(bytes)).toBe(true);
    expect(bytes.length).toBeGreaterThan(5000);
  });

  it("renders a PNG with CORS headers for /api/card/claim/[id]", async () => {
    const res = await getClaimCard(
      new Request("http://localhost/api/card/claim/c_8e3658202202"),
      { params: Promise.resolve({ id: "c_8e3658202202" }) }
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("image/png");
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect(hasPngSignature(bytes)).toBe(true);
    expect(bytes.length).toBeGreaterThan(5000);
  });

  it("returns 404 for unknown slug or claim id", async () => {
    const missingPerson = await getPersonCard(
      new Request("http://localhost/api/card/not-a-real-person"),
      { params: Promise.resolve({ slug: "not-a-real-person" }) }
    );
    expect(missingPerson.status).toBe(404);

    const missingClaim = await getClaimCard(
      new Request("http://localhost/api/card/claim/c_does_not_exist"),
      { params: Promise.resolve({ id: "c_does_not_exist" }) }
    );
    expect(missingClaim.status).toBe(404);
  });
});
