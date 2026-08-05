import { cn } from "./utils";

describe("cn", () => {
  it("junta classes simples", () => {
    expect(cn("a", "b")).toBe("a b");
  });

  it("ignora valores falsy", () => {
    expect(cn("a", false, undefined, null, 0, "b")).toBe("a b");
  });

  it("mescla classes conflitantes do tailwind", () => {
    expect(cn("px-2", "px-4")).toBe("px-4");
  });

  it("combina clsx e tailwind-merge", () => {
    expect(cn("p-4", { "text-red-500": true }, "text-red-500")).toBe(
      "p-4 text-red-500",
    );
  });
});
