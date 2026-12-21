import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { isoToDateInput, longDate, maskDateInput, maskTimeInput, nowTime, parseDateInput, parseTimeInput } from "./format";

describe("campos de data digitada", () => {
  it("máscara põe as barras sozinha", () => {
    assert.equal(maskDateInput("2"), "2");
    assert.equal(maskDateInput("281"), "28/1");
    assert.equal(maskDateInput("28102"), "28/10/2");
    assert.equal(maskDateInput("28102027"), "28/10/2027");
    assert.equal(maskDateInput("281020279999"), "28/10/2027");
    assert.equal(maskDateInput("28 de out"), "28 de out");
  });

  it("lê os formatos comuns e o da tela da Anthropic", () => {
    for (const t of ["28/10/2027", "28102027", "28-10-2027", "2027-10-28", "28/10/27", "28 de out. de 2027", "28 de outubro de 2027", "28 out 2027", "28 de Out. de 2027"]) {
      assert.equal(parseDateInput(t), "2027-10-28", t);
    }
    assert.equal(parseDateInput("1/3/2027"), "2027-03-01");
    assert.equal(parseDateInput("29 de fev. de 2028"), "2028-02-29");
  });

  it("recusa incompleta e inexistente", () => {
    for (const t of ["", "28/10", "28/10/202", "31/02/2027", "29/02/2027", "00/10/2027", "28/13/2027", "28 de xyz de 2027", "abc"]) {
      assert.equal(parseDateInput(t), null, t);
    }
  });

  it("ISO ↔ dd/mm/aaaa e data por extenso", () => {
    assert.equal(isoToDateInput("2027-10-28"), "28/10/2027");
    assert.equal(isoToDateInput(""), "");
    assert.equal(longDate("2027-10-28"), "quinta-feira, 28 de outubro de 2027");
  });
});

describe("campos de horário digitado", () => {
  it("máscara põe os dois-pontos sozinha", () => {
    assert.equal(maskTimeInput("1"), "1");
    assert.equal(maskTimeInput("172"), "17:2");
    assert.equal(maskTimeInput("172130"), "17:21:30");
    assert.equal(maskTimeInput("17213099"), "17:21:30");
  });

  it("lê hh:mm e hh:mm:ss", () => {
    assert.equal(parseTimeInput("17:21:30"), "17:21:30");
    assert.equal(parseTimeInput("172130"), "17:21:30");
    assert.equal(parseTimeInput("9:00"), "09:00");
    assert.equal(parseTimeInput("0900"), "09:00");
    for (const t of ["", "1", "17:2", "24:00", "12:60", "12:00:60", "17:21:3"]) assert.equal(parseTimeInput(t), null, t);
  });

  it("agora em Brasília no formato HH:MM:SS", () => {
    assert.match(nowTime(), /^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/);
  });
});
