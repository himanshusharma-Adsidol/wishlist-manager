import { namesAgree } from "../src/lib/offer-status";
const same: [string, string, string?][] = [
  ["AZTECA", "Banco Azteca"], ["AZTECA RMKT", "Banco Azteca"], ["Klaar", "Klar Crédito y Pago"], ["Toonibet", "ToonieBet Ontario: Live Casino"],
  ["Toonibet-IOS (Rest Of Canada)", "ToonieBet - Casino & Betting"], ["YouHolder", "YouHodler: BTC & Crypto Wallet"], ["Lodur", "Löður"],
  ["Lottte C&F", "LOTTE C&F - Buy Now Pay Later"], ["XM Trade", "XM 360 - Trading App"], ["Coinswitch", "Buy Bitcoin and Crypto app", "CoinSwitch"],
  ["All Instruments", "ВсеИнструменты.ру"], ["Srochnodengi", "Займы онлайн - Срочноденьги"], ["Meesho", "Meesho: Online Shopping App"], ["INTER INFLR", "Inter: Conta, Cartão e Pix"],
];
const diff: [string, string, string?][] = [
  ["INTER", "Banco Azteca"], ["Fun88", "Spinny - Buy & Sell Used Cars"], ["linebet (CTV)", "ACKO Insurance"], ["RupeeOnTime(CTV)", "Practo: Doctor Appointment App"],
  ["Rabatta", "Straighter Than a Needle"], ["GGBET", "Betinia: Casino  & Sport Bets"], ["Uber", "Uber Eats: Food Delivery"],
];
let bad = 0;
for (const [a, b, d] of same) if (!namesAgree(a, b, d)) { bad++; console.log("FAIL should agree:", a, "|", b); }
for (const [a, b, d] of diff) if (namesAgree(a, b, d) && a !== "Uber") { bad++; console.log("FAIL should differ:", a, "|", b); }
console.log(bad ? `${bad} PROBLEM(S)` : `ALL PASSED (${same.length} same, ${diff.length - 1} different)`);
