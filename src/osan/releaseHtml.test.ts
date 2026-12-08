import { expect, it, vi } from "vitest";
import type { Cube } from "./surveyCube";
import { prepareRelease } from "./releaseHtml";

vi.mock("./surveyRelease", () => ({ projectRelease: () => ({ label: "Texto en español </script>" }) }));
it("embeds only the projection and prevents an HTML script breakout", () => {
  const r = prepareRelease({ private: "secret" } as unknown as Cube, btoa("<script>__OSAN_RESULTS__</script>"));
  expect(r.file).not.toContain("secret");
  expect(r.file.split("</script>")).toHaveLength(2);
  expect(JSON.parse(r.text)).toEqual({ label: "Texto en español </script>" });
});
it("rejects a missing or ambiguous injection site", () => {
  for (const html of ["wrong", "__OSAN_RESULTS__ __OSAN_RESULTS__"])
    expect(() => prepareRelease({} as Cube, btoa(html))).toThrow();
});
