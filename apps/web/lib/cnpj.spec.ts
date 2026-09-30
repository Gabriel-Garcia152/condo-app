import { formatCnpj, onlyDigits } from "./cnpj";

describe("formatCnpj", () => {
  it("formata os 14 dígitos progressivamente", () => {
    expect(formatCnpj("12")).toBe("12");
    expect(formatCnpj("12345")).toBe("12.345");
    expect(formatCnpj("12345678")).toBe("12.345.678");
    expect(formatCnpj("123456780001")).toBe("12.345.678/0001");
    expect(formatCnpj("12345678000195")).toBe("12.345.678/0001-95");
  });

  it("ignora caracteres não numéricos e limita a 14 dígitos", () => {
    expect(formatCnpj("12.345.678/0001-95")).toBe("12.345.678/0001-95");
    expect(formatCnpj("12a34b56c78d00e01f95")).toBe("12.345.678/0001-95");
    expect(formatCnpj("123456780001959999")).toBe("12.345.678/0001-95");
  });
});

describe("onlyDigits", () => {
  it("remove toda a pontuação", () => {
    expect(onlyDigits("12.345.678/0001-95")).toBe("12345678000195");
    expect(onlyDigits("")).toBe("");
  });
});
