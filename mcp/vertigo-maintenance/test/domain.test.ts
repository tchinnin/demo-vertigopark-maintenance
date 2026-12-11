import { describe, expect, it } from "vitest";
import {
  estimatedHours, localToUtcIso, normalize, odataString, partLabel, suggestSlot, suggestedPriority, wearLevel, wearPercent,
} from "../src/domain.js";

describe("usure", () => {
  it("wearPercent = min(100, compteur / durée de vie), arrondi", () => {
    expect(wearPercent(4730, 5500)).toBe(86);
    expect(wearPercent(9000, 5500)).toBe(100);
    expect(wearPercent(10, 0)).toBe(0);
    expect(wearPercent(null, 100)).toBe(0);
  });

  it("niveaux : < 50, 50–70, 70–85, > 85", () => {
    expect([10, 50, 69, 70, 85, 86].map(wearLevel)).toEqual(["ok", "watch", "watch", "warn", "warn", "critical"]);
  });

  it("priorité suggérée", () => {
    expect(suggestedPriority([40, 60])).toBe("Normal");
    expect(suggestedPriority([86])).toBe("High");
    expect(suggestedPriority([100, 20])).toBe("Urgent");
    expect(suggestedPriority([])).toBe("Normal");
  });

  it("durée estimée au quart d'heure supérieur (60 min par défaut)", () => {
    expect(estimatedHours([30, 75])).toBe(1.75);
    expect(estimatedHours([50, null])).toBe(2);
  });
});

describe("créneau hors ouverture", () => {
  const open = (date: string, opening = 660) => ({ date, isOpen: true, openingMinute: opening, closingMinute: 1140 });

  it("jour ouvert : se termine à l'ouverture", () => {
    expect(suggestSlot([open("2026-12-12")], 1.75, "2026-12-12")).toEqual({
      date: "2026-12-12", startMinute: 555, endMinute: 660, outsideOpeningHours: true,
    });
  });

  it("jour fermé : 08:00 + durée ; ignore les jours avant fromDate", () => {
    const cal = [{ date: "2026-12-12", isOpen: false, openingMinute: null, closingMinute: null }, { date: "2026-12-13", isOpen: false, openingMinute: null, closingMinute: null }];
    expect(suggestSlot(cal, 3, "2026-12-13")).toMatchObject({ date: "2026-12-13", startMinute: 480, endMinute: 660 });
  });

  it("intervention trop longue pour la matinée : jour fermé suivant, sinon 06:00 avec chevauchement", () => {
    const cal = [open("2026-12-12", 600), { date: "2026-12-14", isOpen: false, openingMinute: null, closingMinute: null }];
    expect(suggestSlot(cal, 7.5, "2026-12-12")).toMatchObject({ date: "2026-12-14", outsideOpeningHours: true });
    expect(suggestSlot([open("2026-12-12", 600)], 7.5, "2026-12-12")).toMatchObject({ date: "2026-12-12", startMinute: 360, outsideOpeningHours: false });
  });
});

describe("utilitaires", () => {
  it("heure du parc → UTC (hiver et été)", () => {
    expect(localToUtcIso("2026-12-14", 360)).toBe("2026-12-14T05:00:00Z");
    expect(localToUtcIso("2027-07-01", 360)).toBe("2027-07-01T04:00:00Z");
    expect(localToUtcIso("2026-12-14", 1500)).toBe("2026-12-15T00:00:00Z");
  });

  it("libellés et chaînes OData", () => {
    expect(partLabel("Barres ventrales – voiture 4 · Hyperloop X", "Hyperloop X")).toBe("Barres ventrales – voiture 4");
    expect(partLabel("Moteur", "Autre")).toBe("Moteur");
    expect(normalize(" Éruption ")).toBe("eruption");
    expect(odataString("Tombeau d'Anubis")).toBe("'Tombeau d''Anubis'");
  });
});
