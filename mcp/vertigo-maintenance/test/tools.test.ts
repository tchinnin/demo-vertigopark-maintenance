import { beforeEach, describe, expect, it } from "vitest";
import type { CallToolResult } from "@modelcontextprotocol/server";
import type { RideModelChunk, RideView } from "../src/contracts.js";
import { DataverseError, type BatchOperation, type DataverseClient } from "../src/dataverse/client.js";
import { createRepository, SETS } from "../src/repository.js";
import type { ToolContext } from "../src/tools/context.js";
import { clearModelCache, registerGetRideModel } from "../src/tools/get_ride_model.js";
import { registrars } from "../src/tools/index.js";

const FV = "@OData.Community.Display.V1.FormattedValue";
const PARK = "aaaaaaaa-0000-0000-0000-000000000006";
const TYPE = "bbbbbbbb-0000-0000-0000-000000000002";
const ASSET = "bc4325d3-b7d6-f111-a05d-70a8a55b9936";
const REF_LAP = "6220de19-b8d6-f111-a05d-7c1e5227b3c0";
const REF_SNS = "6e8c381b-b8d6-f111-a05d-70a8a55b9936";
const P_BAR4 = "86561ed0-0a60-572e-9f2b-eecd5a75a06d";
const P_BAR1 = "74161ced-86d5-5090-88bb-b783e2123438";
const P_SNS = "1d1e4ed8-0cdc-5851-b061-168403d3aff5";
const WO = "53bfb814-d54c-5720-bd39-009eeb4da95e";
const NEW_WO = "99999999-0000-0000-0000-000000000001";

const asset = (id: string, code: string, park: string, parkName: string) => ({
  tchinnin_vtgmnt_assetid: id, tchinnin_code: code, tchinnin_name: "Hyperloop X", _tchinnin_parkid_value: park, [`_tchinnin_parkid_value${FV}`]: parkName,
  _tchinnin_themedzoneid_value: "z", [`_tchinnin_themedzoneid_value${FV}`]: "Cité du Futur", _tchinnin_assettypeid_value: TYPE,
  tchinnin_statuscode: 999610000, tchinnin_maxwearpercent: 89, tchinnin_criticalpartcount: 2,
});
const part = (id: string, mesh: string, name: string, path: string, counter: number, ref: string) => ({
  tchinnin_vtgmnt_installedpartid: id, tchinnin_name: `${name} · Hyperloop X`, tchinnin_meshname: mesh, tchinnin_treepath: path,
  tchinnin_counter: counter, tchinnin_dailywearpercent: 0.12, tchinnin_estimatedendoflifedate: "2027-06-07T00:00:00Z",
  tchinnin_installationdate: "2024-09-07", _tchinnin_partreferenceid_value: ref,
});

const DATA: Record<string, Array<Record<string, unknown>>> = {
  [SETS.park]: [
    { tchinnin_vtgmnt_parkid: PARK, tchinnin_code: "PARC-06", tchinnin_name: "Vertigo Bayern" },
    { tchinnin_vtgmnt_parkid: "p1", tchinnin_code: "PARC-01", tchinnin_name: "Vertigo Atlantique" },
  ],
  [SETS.assetType]: [
    { tchinnin_vtgmnt_assettypeid: TYPE, tchinnin_code: "TYP-02", tchinnin_name: "Grand huit familial", tchinnin_categorycode: 999610000, tchinnin_modelfile_name: "grand-huit-familial.glb", modifiedon: "2026-11-02T10:00:00Z" },
    { tchinnin_vtgmnt_assettypeid: "t-infra", tchinnin_code: "INF-01", tchinnin_name: "Transformateur", tchinnin_categorycode: 999610001, tchinnin_modelfile_name: null, modifiedon: "x" },
  ],
  [SETS.asset]: [asset(ASSET, "EQ-06-004", PARK, "Vertigo Bayern"), asset("d8f3e7a2-b7d6-f111-a05d-70a8a55b9936", "EQ-01-016", "p1", "Vertigo Atlantique")],
  [SETS.installedPart]: [
    part(P_BAR4, "P_BARRE_V04", "Barres ventrales – voiture 4", "Voiture 4/Barres ventrales", 4730, REF_LAP),
    part(P_BAR1, "P_BARRE_V01", "Barres ventrales – voiture 1", "Voiture 1/Barres ventrales", 4624, REF_LAP),
    part(P_SNS, "P_CAPTEUR_BLOC", "Capteurs de la zone de bloc", "Capteurs de la zone de bloc", 11926, REF_SNS),
  ],
  [SETS.partReference]: [
    { tchinnin_vtgmnt_partreferenceid: REF_LAP, tchinnin_code: "REF-TYP02-LAP-002", tchinnin_name: "Barre ventrale", tchinnin_familycode: 999610003, tchinnin_criticalitycode: 999610000, tchinnin_lifespan: 5500, tchinnin_lifespanunitcode: 999610000, tchinnin_unitprice: 2388.35, tchinnin_leadtimedays: 57, tchinnin_replacementminutes: 75 },
    { tchinnin_vtgmnt_partreferenceid: REF_SNS, tchinnin_code: "REF-TYP02-SNS-004", tchinnin_name: "Capteur", tchinnin_familycode: 999610008, tchinnin_criticalitycode: 999610002, tchinnin_lifespan: 13400, tchinnin_lifespanunitcode: 999610000, tchinnin_unitprice: 270.26, tchinnin_leadtimedays: 22, tchinnin_replacementminutes: 30 },
  ],
  [SETS.stockLevel]: [{ _tchinnin_partreferenceid_value: REF_SNS, tchinnin_quantity: 4 }],
  [SETS.workOrder]: [
    { tchinnin_vtgmnt_workorderid: WO, tchinnin_name: "OT-047948", tchinnin_title: "Remplacement barre voiture 1", tchinnin_typecode: 999610001, tchinnin_statuscode: 999610001, tchinnin_prioritycode: 999610002, tchinnin_plannedstartdatetime: "2026-12-30T05:00:00Z", tchinnin_plannedenddatetime: null },
  ],
  [SETS.workOrderLine]: [{ _tchinnin_workorderid_value: WO, _tchinnin_installedpartid_value: P_BAR1 }],
  [SETS.calendarDay]: [
    { tchinnin_calendardate: "2026-12-12", tchinnin_isopen: true, tchinnin_openingminute: 660, tchinnin_closingminute: 1140 },
    { tchinnin_calendardate: "2026-12-13", tchinnin_isopen: false, tchinnin_openingminute: null, tchinnin_closingminute: null },
  ],
};

function fakeDv() {
  const calls = { list: [] as string[], batch: [] as BatchOperation[][], downloads: 0 };
  const dv: DataverseClient = {
    async list<T>(set: string, query = "") {
      calls.list.push(`${set}?${decodeURIComponent(query)}`);
      let rows = DATA[set] ?? [];
      const q = decodeURIComponent(query);
      if (set === SETS.asset && q.includes("tchinnin_code eq 'EQ-06-004'")) rows = rows.filter((r) => r.tchinnin_code === "EQ-06-004");
      if (set === SETS.asset && q.includes(`_tchinnin_parkid_value eq ${PARK}`)) rows = rows.filter((r) => r._tchinnin_parkid_value === PARK);
      return rows as T[];
    },
    async get<T>(set: string, id: string) {
      if (set === SETS.workOrder && id === NEW_WO) {
        return { tchinnin_vtgmnt_workorderid: NEW_WO, tchinnin_name: "OT-055001", tchinnin_title: "t", tchinnin_typecode: 999610000, tchinnin_statuscode: 999610000, tchinnin_prioritycode: 999610002, tchinnin_plannedstartdatetime: "2026-12-12T08:15:00Z" } as T;
      }
      const key = { [SETS.asset]: "tchinnin_vtgmnt_assetid", [SETS.assetType]: "tchinnin_vtgmnt_assettypeid" }[set];
      const row = (DATA[set] ?? []).find((r) => key && r[key] === id);
      if (!row) throw new DataverseError("Not found", 404);
      return row as T;
    },
    async create() { return NEW_WO; },
    async update() {},
    async remove() {},
    async batch(ops) {
      calls.batch.push(ops);
      return [NEW_WO, "l1", "l2"];
    },
    async downloadFile() {
      calls.downloads++;
      return new Uint8Array(Array.from({ length: 10 }, (_, i) => i));
    },
  };
  return { dv, calls };
}

type Handler = (args: Record<string, unknown>, extra?: unknown) => Promise<CallToolResult>;
function setup(chunkBytes?: number) {
  const { dv, calls } = fakeDv();
  const tools = new Map<string, { config: Record<string, unknown>; cb: Handler }>();
  const server = {
    registerTool: (name: string, config: Record<string, unknown>, cb: Handler) => {
      tools.set(name, { config, cb });
      return {};
    },
  };
  const ctx: ToolContext = { dv, repo: createRepository(dv), today: () => "2026-12-11" };
  const list = chunkBytes ? [...registrars.slice(0, 3), registerGetRideModel(chunkBytes)] : registrars;
  for (const r of list) r(server as never, ctx);
  const call = (name: string, args: Record<string, unknown> = {}) => tools.get(name)!.cb(args, {});
  return { tools, call, calls };
}
const text = (r: CallToolResult) => (r.content[0] as { text: string }).text;

beforeEach(() => clearModelCache());

describe("déclaration des outils", () => {
  it("open_ride_3d et create_work_order portent le widget, get_ride_model est réservé à l'app", () => {
    const { tools } = setup();
    expect([...tools.keys()].sort()).toEqual(["create_work_order", "get_ride_model", "open_ride_3d", "search_rides"]);
    const meta = (n: string) => (tools.get(n)!.config._meta as { ui: { resourceUri: string; visibility?: string[] } }).ui;
    expect(meta("open_ride_3d").resourceUri).toBe("ui://vertigo/ride-3d.html");
    expect(meta("create_work_order").resourceUri).toBe("ui://vertigo/ride-3d.html");
    expect(meta("get_ride_model").visibility).toEqual(["app"]);
    expect(tools.get("search_rides")!.config._meta).toBeUndefined();
  });
});

describe("open_ride_3d", () => {
  it("résout par code, calcule l'usure, le stock et les OT ouverts", async () => {
    const { call } = setup();
    const res = await call("open_ride_3d", { ride: "EQ-06-004" });
    expect(res.isError).toBeFalsy();
    const view = res.structuredContent as unknown as RideView;
    expect(view.ride).toMatchObject({ code: "EQ-06-004", parkName: "Vertigo Bayern", typeCode: "TYP-02", status: "Ouvert" });
    expect(view.model).toEqual({ assetTypeId: TYPE, fileName: "grand-huit-familial.glb" });
    expect(view.parts.map((p) => [p.label, p.wear])).toEqual([
      ["Capteurs de la zone de bloc", 89],
      ["Barres ventrales – voiture 4", 86],
      ["Barres ventrales – voiture 1", 84],
    ]);
    const sns = view.parts[0]!;
    expect(sns).toMatchObject({ family: "Électrique", criticality: "Confort", unit: "heures", stock: 4, endOfLife: "2027-06-07" });
    expect(view.parts[1]!.stock).toBeNull();
    expect(view.parts[2]!.openWorkOrder).toEqual({ id: WO, number: "OT-047948" });
    expect(view.workOrders[0]).toMatchObject({ number: "OT-047948", type: "Correctif", status: "Planifié", priority: "Haute", partIds: [P_BAR1] });
    expect(view.calendar).toHaveLength(2);
    expect(text(res)).toContain("2 critiques (> 85 %)");
    expect(text(res)).toContain(`[${P_SNS}]`);
  });

  it("nom ambigu : demande le parc ou le code", async () => {
    const { call } = setup();
    const res = await call("open_ride_3d", { ride: "Hyperloop X" });
    expect(res.isError).toBe(true);
    expect(text(res)).toContain("Hyperloop X (Vertigo Bayern, EQ-06-004)");
    const ok = await call("open_ride_3d", { ride: "Hyperloop X", park: "bayern" });
    expect(ok.isError).toBeFalsy();
  });
});

describe("search_rides", () => {
  it("filtre sur les types d'attraction et trie par usure", async () => {
    const { call, calls } = setup();
    const res = await call("search_rides", { park: "PARC-06", minWear: 85 });
    expect(res.isError).toBeFalsy();
    const q = calls.list.find((l) => l.startsWith(SETS.asset))!;
    expect(q).toContain(`PropertyValues=['${TYPE}']`);
    expect(q).toContain("tchinnin_maxwearpercent ge 85");
    expect(q).toContain("$orderby=tchinnin_maxwearpercent desc");
    expect(text(res)).toContain("Hyperloop X (EQ-06-004) · Vertigo Bayern");
  });
});

describe("create_work_order", () => {
  it("crée l'OT et ses lignes dans un seul lot, hors heures d'ouverture", async () => {
    const { call, calls } = setup();
    const res = await call("create_work_order", { ride: ASSET, partIds: [P_BAR4, P_SNS] });
    expect(res.isError).toBeFalsy();
    const [ops] = calls.batch;
    expect(ops).toHaveLength(3);
    const wo = ops![0]!;
    expect(wo).toMatchObject({ method: "POST", path: SETS.workOrder });
    expect(wo.body).toMatchObject({
      tchinnin_title: "Remplacement de 2 pièces usées – Hyperloop X",
      [`tchinnin_AssetId@odata.bind`]: `/${SETS.asset}(${ASSET})`,
      tchinnin_typecode: 999610000,
      tchinnin_statuscode: 999610000,
      tchinnin_prioritycode: 999610002,
      // 75 + 30 min = 1,75 h, fin à l'ouverture (11:00 heure de Paris = 10:00 UTC)
      tchinnin_estimatedhours: 1.75,
      tchinnin_plannedstartdatetime: "2026-12-12T08:15:00Z",
      tchinnin_plannedenddatetime: "2026-12-12T10:00:00Z",
      tchinnin_visitorimpact: 0,
    });
    expect(String(wo.body!.tchinnin_description)).toContain("Barres ventrales – voiture 4 : usure 86 %");
    expect(ops![1]!.body).toMatchObject({
      "tchinnin_WorkOrderId@odata.bind": "$1",
      "tchinnin_InstalledPartId@odata.bind": `/${SETS.installedPart}(${P_BAR4})`,
      "tchinnin_PartReferenceId@odata.bind": `/${SETS.partReference}(${REF_LAP})`,
      tchinnin_actioncode: 999610000,
      tchinnin_quantity: 1,
    });
    const view = res.structuredContent as unknown as RideView;
    expect(view.created).toMatchObject({ number: "OT-055001", partIds: [P_BAR4, P_SNS] });
  });

  it("créneau explicite en heure du parc, sans impact visiteurs imposé", async () => {
    const { call, calls } = setup();
    await call("create_work_order", { ride: "EQ-06-004", partIds: [P_SNS], plannedStart: "2026-12-20T07:00", priority: "Urgent", type: "Corrective" });
    const body = calls.batch[0]![0]!.body!;
    expect(body).toMatchObject({ tchinnin_plannedstartdatetime: "2026-12-20T06:00:00Z", tchinnin_plannedenddatetime: "2026-12-20T06:30:00Z", tchinnin_prioritycode: 999610003, tchinnin_typecode: 999610001 });
    expect(body).not.toHaveProperty("tchinnin_visitorimpact");
  });

  it("refuse une pièce déjà dans un OT ouvert ou inconnue, sans rien écrire", async () => {
    const { call, calls } = setup();
    const busy = await call("create_work_order", { ride: ASSET, partIds: [P_BAR1] });
    expect(busy.isError).toBe(true);
    expect(text(busy)).toContain("OT-047948");
    const unknown = await call("create_work_order", { ride: ASSET, partIds: ["00000000-0000-0000-0000-000000000000"] });
    expect(unknown.isError).toBe(true);
    expect(calls.batch).toHaveLength(0);
  });
});

describe("validation des entrées", () => {
  it("accepte les GUID Dataverse qui ne suivent pas la RFC 4122", () => {
    const { tools } = setup();
    const schema = (name: string) => tools.get(name)!.config.inputSchema as { safeParse: (v: unknown) => { success: boolean } };
    expect(schema("get_ride_model").safeParse({ assetTypeId: TYPE, chunk: 0 }).success).toBe(true);
    expect(schema("create_work_order").safeParse({ ride: "EQ-KRAKEN", partIds: [PARK, P_BAR4] }).success).toBe(true);
    expect(schema("get_ride_model").safeParse({ assetTypeId: "pas-un-guid", chunk: 0 }).success).toBe(false);
  });
});

describe("get_ride_model", () => {
  it("découpe le .glb en morceaux base64 et le garde en cache", async () => {
    const { call, calls } = setup(4);
    const parts: number[] = [];
    let chunks = 1;
    for (let i = 0; i < chunks; i++) {
      const r = (await call("get_ride_model", { assetTypeId: TYPE, chunk: i })).structuredContent as unknown as RideModelChunk;
      chunks = r.chunks;
      parts.push(...Buffer.from(r.data, "base64"));
    }
    expect(chunks).toBe(3);
    expect(parts).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(calls.downloads).toBe(1);
    const out = await call("get_ride_model", { assetTypeId: TYPE, chunk: 3 });
    expect(out.isError).toBe(true);
  });
});
