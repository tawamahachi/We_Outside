import { describe, expect, it } from "vitest";
import {
  looksLikeEcocashTransfer,
  normalizeSenderName,
  parseEcocashSms,
} from "../../lib/ecocash-sms";

// Real forwarded EcoCash confirmation SMSes (2026 format) — line breaks vary
// between messages exactly as received.
const REAL_SAMPLES: Array<{ sms: string; amount: string; ref: string; name: string }> = [
  {
    sms: "Transfer Confirmation: USD 1.00 from LUKE MUFARO MATAMBO.\n\nApproval Code:\n\nPP260426.2212.T3945986\n\nNew balance: USD 2.86.",
    amount: "1.00",
    ref: "PP260426.2212.T3945986",
    name: "LUKE MUFARO MATAMBO",
  },
  {
    sms: "Transfer Confirmation: USD 12.00 from\n\nRUMBIDZAI MAHACHI.\n\nApproval Code: PP260507.1414.T4258121 New balance: USD 33.19.",
    amount: "12.00",
    ref: "PP260507.1414.T4258121",
    name: "RUMBIDZAI MAHACHI",
  },
  {
    sms: "\nTransfer Confirmation: USD 40.00 from ROBSON IGNATIOUS MAHACHI.\n\nApproval Code:\n\nPP260516.0720.T8093213\n\nNew balance: USD 59.83.",
    amount: "40.00",
    ref: "PP260516.0720.T8093213",
    name: "ROBSON IGNATIOUS MAHACHI",
  },
  {
    sms: "\nTransfer Confirmation: USD 2.00 from KELVIN KUNDAI MATARUSE.\n\nApproval Code:\n\nPP260523.2340.T2607605\n\nNew balance: USD 2.33\n",
    amount: "2.00",
    ref: "PP260523.2340.T2607605",
    name: "KELVIN KUNDAI MATARUSE",
  },
];

describe("parseEcocashSms", () => {
  it.each(REAL_SAMPLES)("parses real sample $ref", ({ sms, amount, ref, name }) => {
    expect(parseEcocashSms(sms)).toEqual({
      amount,
      currency: "USD",
      ref,
      senderName: name,
    });
  });

  it("is case-insensitive and tolerant of extra whitespace", () => {
    const sms =
      "transfer   confirmation:  usd 2.99 from  Jane   Doe .  approval code  PP260601.0900.T1234567  New balance: USD 10.00";
    expect(parseEcocashSms(sms)).toEqual({
      amount: "2.99",
      currency: "USD",
      ref: "PP260601.0900.T1234567",
      senderName: "JANE DOE",
    });
  });

  it("strips thousands separators from the amount", () => {
    const sms =
      "Transfer Confirmation: USD 1,024.99 from JOHN SMITH.\nApproval Code: PP260601.0900.T7654321 New balance: USD 2,000.00.";
    expect(parseEcocashSms(sms)?.amount).toBe("1024.99");
  });

  it("rejects non-USD transfers (ZiG stays unparsed by design)", () => {
    const sms =
      "Transfer Confirmation: ZiG 50.00 from JOHN SMITH.\nApproval Code: PP260601.0900.T1111111 New balance: ZiG 90.00.";
    expect(parseEcocashSms(sms)).toBeNull();
    expect(looksLikeEcocashTransfer(sms)).toBe(true); // still alert-worthy
  });

  it("rejects transfers missing an approval code", () => {
    expect(
      parseEcocashSms("Transfer Confirmation: USD 2.00 from KELVIN MATARUSE."),
    ).toBeNull();
  });

  it("rejects unrelated EcoCash messages", () => {
    const promo = "EcoCash: Dial *151# to check your balance. Data bundles now available!";
    expect(parseEcocashSms(promo)).toBeNull();
    expect(looksLikeEcocashTransfer(promo)).toBe(false);
  });
});

describe("normalizeSenderName", () => {
  it("uppercases, collapses whitespace and strips punctuation", () => {
    expect(normalizeSenderName("  Luke  Mufaro\nMatambo. ")).toBe("LUKE MUFARO MATAMBO");
    expect(normalizeSenderName("Anne-Marie O'Brien")).toBe("ANNE MARIE O BRIEN");
  });

  it("returns empty string when nothing is left", () => {
    expect(normalizeSenderName(" 077-123 ")).toBe("");
  });
});
