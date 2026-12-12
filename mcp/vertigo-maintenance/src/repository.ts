/**
 * Accès aux données VertigoPark (tables tchinnin_vtgmnt_*), au-dessus du client Dataverse.
 * Toutes les lectures et écritures portent le jeton de l'utilisateur : ses rôles de sécurité s'appliquent.
 */
import type { CalendarDay, PartView, RideSummary, WorkOrderSummary } from "./contracts.js";
import type { DataverseClient } from "./dataverse/client.js";
import {
  ASSET_CATEGORY_RIDE, OPEN_WORK_ORDER_STATUSES, addDays, assetStatusLabel, criticalityLabel, lifespanUnitLabel, normalize,
  odataString, partFamilyLabel, partLabel, wearPercent, workOrderPriorityLabel, workOrderStatusLabel, workOrderTypeLabel,
} from "./domain.js";

const FV = "@OData.Community.Display.V1.FormattedValue";
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const SETS = {
  park: "tchinnin_vtgmnt_parks",
  assetType: "tchinnin_vtgmnt_assettypes",
  asset: "tchinnin_vtgmnt_assets",
  installedPart: "tchinnin_vtgmnt_installedparts",
  partReference: "tchinnin_vtgmnt_partreferences",
  stockLevel: "tchinnin_vtgmnt_stocklevels",
  workOrder: "tchinnin_vtgmnt_workorders",
  workOrderLine: "tchinnin_vtgmnt_workorderlines",
  // Pluriel généré par Dataverse pour « …day » : « …daies » (et non « …days »).
  calendarDay: "tchinnin_vtgmnt_parkcalendardaies",
} as const;

export class NotFoundError extends Error {}
export class AmbiguousError extends Error {
  constructor(message: string, readonly candidates: string[]) {
    super(message);
  }
}

/** Filtre OData « colonne dans la liste » (fonction Dataverse In). */
export function inFilter(column: string, ids: string[]): string {
  return `Microsoft.Dynamics.CRM.In(PropertyName='${column}',PropertyValues=[${ids.map(odataString).join(",")}])`;
}

/** Découpe une liste d'ids pour garder des URL courtes. */
function chunks<T>(list: T[], size = 50): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

type Row = Record<string, unknown>;
const str = (r: Row, k: string) => (r[k] == null ? null : String(r[k]));
const num = (r: Row, k: string) => (r[k] == null ? null : Number(r[k]));
const dateOnly = (v: string | null) => (v ? v.slice(0, 10) : null);

export interface Park { id: string; code: string; name: string }
export interface AssetType { id: string; code: string; name: string; isRide: boolean; modelFileName: string | null; modifiedOn: string }

export interface Repository {
  parks(): Promise<Park[]>;
  assetTypes(): Promise<AssetType[]>;
  assetType(id: string): Promise<AssetType>;
  resolvePark(ref: string): Promise<Park>;
  searchRides(opts: { query?: string; parkId?: string; minWear?: number; limit: number }): Promise<{ rides: RideSummary[]; total: number }>;
  resolveRide(ref: string, parkRef?: string): Promise<RideSummary>;
  parts(ride: RideSummary): Promise<PartView[]>;
  openWorkOrders(assetId: string): Promise<WorkOrderSummary[]>;
  calendar(parkId: string, from: string, days: number): Promise<CalendarDay[]>;
  downloadModel(assetTypeId: string): Promise<Uint8Array>;
}

const ASSET_SELECT = [
  "tchinnin_vtgmnt_assetid", "tchinnin_code", "tchinnin_name", "_tchinnin_parkid_value", "_tchinnin_themedzoneid_value",
  "_tchinnin_assettypeid_value", "tchinnin_statuscode", "tchinnin_maxwearpercent", "tchinnin_criticalpartcount",
].join(",");

export function createRepository(dv: DataverseClient): Repository {
  // Mémo par requête MCP (un repository par requête) : parcs et types ne changent pas pendant un appel.
  let parksP: Promise<Park[]> | undefined;
  let typesP: Promise<AssetType[]> | undefined;

  const toType = (r: Row): AssetType => ({
    id: String(r.tchinnin_vtgmnt_assettypeid),
    code: String(r.tchinnin_code),
    name: String(r.tchinnin_name),
    isRide: Number(r.tchinnin_categorycode) === ASSET_CATEGORY_RIDE,
    modelFileName: str(r, "tchinnin_modelfile_name"),
    modifiedOn: String(r.modifiedon ?? ""),
  });

  const repo: Repository = {
    parks() {
      parksP ??= dv
        .list<Row>(SETS.park, "$select=tchinnin_vtgmnt_parkid,tchinnin_code,tchinnin_name&$orderby=tchinnin_name")
        .then((rows) => rows.map((r) => ({ id: String(r.tchinnin_vtgmnt_parkid), code: String(r.tchinnin_code), name: String(r.tchinnin_name) })));
      return parksP;
    },

    assetTypes() {
      typesP ??= dv
        .list<Row>(SETS.assetType, "$select=tchinnin_vtgmnt_assettypeid,tchinnin_code,tchinnin_name,tchinnin_categorycode,tchinnin_modelfile_name,modifiedon")
        .then((rows) => rows.map(toType));
      return typesP;
    },

    async assetType(id) {
      if (!GUID.test(id)) throw new NotFoundError(`Type d'équipement « ${id} » introuvable`);
      const r = await dv.get<Row>(SETS.assetType, id, "$select=tchinnin_vtgmnt_assettypeid,tchinnin_code,tchinnin_name,tchinnin_categorycode,tchinnin_modelfile_name,modifiedon");
      return toType(r);
    },

    async resolvePark(ref) {
      const parks = await repo.parks();
      const n = normalize(ref);
      const exact = parks.filter((p) => p.id.toLowerCase() === n || normalize(p.code) === n || normalize(p.name) === n);
      if (exact.length === 1) return exact[0]!;
      const hits = parks.filter((p) => normalize(p.name).includes(n));
      if (hits.length === 1) return hits[0]!;
      if (!hits.length) throw new NotFoundError(`Aucun parc ne correspond à « ${ref} » (parcs : ${parks.map((p) => p.name).join(", ")})`);
      throw new AmbiguousError(`« ${ref} » correspond à plusieurs parcs`, hits.map((p) => p.name));
    },

    async searchRides({ query, parkId, minWear, limit }) {
      const rideTypes = (await repo.assetTypes()).filter((t) => t.isRide);
      if (!rideTypes.length) return { rides: [], total: 0 };
      const filters = [inFilter("tchinnin_assettypeid", rideTypes.map((t) => t.id))];
      if (parkId) filters.push(`_tchinnin_parkid_value eq ${parkId}`);
      if (minWear != null) filters.push(`tchinnin_maxwearpercent ge ${minWear}`);
      if (query?.trim()) {
        const q = odataString(query.trim());
        filters.push(`(contains(tchinnin_name,${q}) or contains(tchinnin_code,${q}))`);
      }
      const rows = await dv.list<Row>(
        SETS.asset,
        `$select=${ASSET_SELECT}&$filter=${encodeURIComponent(filters.join(" and "))}&$orderby=tchinnin_maxwearpercent desc,tchinnin_name`,
      );
      const types = new Map(rideTypes.map((t) => [t.id.toLowerCase(), t]));
      const rides = rows.map((r) => toRide(r, types));
      return { rides: rides.slice(0, limit), total: rides.length };
    },

    async resolveRide(ref, parkRef) {
      const park = parkRef ? await repo.resolvePark(parkRef) : undefined;
      const types = new Map((await repo.assetTypes()).map((t) => [t.id.toLowerCase(), t]));
      const trimmed = ref.trim();
      let rows: Row[];
      if (GUID.test(trimmed)) {
        rows = [await dv.get<Row>(SETS.asset, trimmed, `$select=${ASSET_SELECT}`)];
      } else {
        const filters = [`(tchinnin_code eq ${odataString(trimmed)} or contains(tchinnin_name,${odataString(trimmed)}))`];
        if (park) filters.push(`_tchinnin_parkid_value eq ${park.id}`);
        rows = await dv.list<Row>(SETS.asset, `$select=${ASSET_SELECT}&$filter=${encodeURIComponent(filters.join(" and "))}&$top=50`);
      }
      const rides = rows.map((r) => toRide(r, types));
      if (!rides.length) throw new NotFoundError(`Aucune attraction ne correspond à « ${ref} »${park ? ` au parc ${park.name}` : ""}`);
      const n = normalize(trimmed);
      const exact = rides.filter((r) => normalize(r.code) === n || r.id.toLowerCase() === n);
      if (exact.length === 1) return exact[0]!;
      const byName = rides.filter((r) => normalize(r.name) === n);
      const pick = byName.length ? byName : rides;
      if (pick.length === 1) return pick[0]!;
      throw new AmbiguousError(
        `« ${ref} » correspond à plusieurs attractions`,
        pick.map((r) => `${r.name} (${r.parkName}, ${r.code})`),
      );
    },

    async parts(ride) {
      const rows = await dv.list<Row>(
        SETS.installedPart,
        "$select=tchinnin_vtgmnt_installedpartid,tchinnin_name,tchinnin_meshname,tchinnin_treepath,tchinnin_counter,tchinnin_dailywearpercent," +
          "tchinnin_estimatedendoflifedate,tchinnin_installationdate,_tchinnin_partreferenceid_value" +
          `&$filter=${encodeURIComponent(`_tchinnin_assetid_value eq ${ride.id} and statecode eq 0`)}`,
      );
      const refIds = [...new Set(rows.map((r) => String(r._tchinnin_partreferenceid_value)).filter((id) => GUID.test(id)))];
      const refs = new Map<string, Row>();
      const stock = new Map<string, number>();
      for (const ids of chunks(refIds)) {
        const [refRows, stockRows] = await Promise.all([
          dv.list<Row>(
            SETS.partReference,
            "$select=tchinnin_vtgmnt_partreferenceid,tchinnin_code,tchinnin_name,tchinnin_familycode,tchinnin_criticalitycode,tchinnin_lifespan," +
              "tchinnin_lifespanunitcode,tchinnin_unitprice,tchinnin_leadtimedays,tchinnin_replacementminutes" +
              `&$filter=${encodeURIComponent(inFilter("tchinnin_vtgmnt_partreferenceid", ids))}`,
          ),
          dv.list<Row>(
            SETS.stockLevel,
            "$select=_tchinnin_partreferenceid_value,tchinnin_quantity" +
              `&$filter=${encodeURIComponent(`_tchinnin_parkid_value eq ${ride.parkId} and ${inFilter("tchinnin_partreferenceid", ids)}`)}`,
          ),
        ]);
        for (const r of refRows) refs.set(String(r.tchinnin_vtgmnt_partreferenceid).toLowerCase(), r);
        for (const s of stockRows) {
          const k = String(s._tchinnin_partreferenceid_value).toLowerCase();
          stock.set(k, (stock.get(k) ?? 0) + Number(s.tchinnin_quantity ?? 0));
        }
      }
      const open = await repo.openWorkOrders(ride.id);
      const openByPart = new Map<string, { id: string; number: string }>();
      for (const wo of open) for (const p of wo.partIds) openByPart.set(p.toLowerCase(), { id: wo.id, number: wo.number });

      return rows
        .map((r): PartView => {
          const refId = String(r._tchinnin_partreferenceid_value).toLowerCase();
          const ref = refs.get(refId) ?? {};
          const lifespan = num(ref, "tchinnin_lifespan") ?? 0;
          const counter = num(r, "tchinnin_counter") ?? 0;
          const id = String(r.tchinnin_vtgmnt_installedpartid);
          return {
            id,
            meshName: str(r, "tchinnin_meshname"),
            label: partLabel(String(r.tchinnin_name), ride.name),
            treePath: str(r, "tchinnin_treepath") ?? partLabel(String(r.tchinnin_name), ride.name),
            family: partFamilyLabel(num(ref, "tchinnin_familycode")),
            criticality: criticalityLabel(num(ref, "tchinnin_criticalitycode")),
            counter,
            lifespan,
            unit: lifespanUnitLabel(num(ref, "tchinnin_lifespanunitcode")),
            wear: wearPercent(counter, lifespan),
            dailyWear: num(r, "tchinnin_dailywearpercent"),
            endOfLife: dateOnly(str(r, "tchinnin_estimatedendoflifedate")),
            installationDate: dateOnly(str(r, "tchinnin_installationdate")),
            reference: {
              id: refId,
              code: str(ref, "tchinnin_code") ?? "—",
              name: str(ref, "tchinnin_name") ?? "—",
              unitPrice: num(ref, "tchinnin_unitprice"),
              leadTimeDays: num(ref, "tchinnin_leadtimedays"),
              replacementMinutes: num(ref, "tchinnin_replacementminutes"),
            },
            stock: stock.has(refId) ? stock.get(refId)! : null,
            openWorkOrder: openByPart.get(id.toLowerCase()) ?? null,
          };
        })
        .sort((a, b) => b.wear - a.wear || a.treePath.localeCompare(b.treePath, "fr"));
    },

    async openWorkOrders(assetId) {
      const status = OPEN_WORK_ORDER_STATUSES.map((s) => `tchinnin_statuscode eq ${s}`).join(" or ");
      const rows = await dv.list<Row>(
        SETS.workOrder,
        "$select=tchinnin_vtgmnt_workorderid,tchinnin_name,tchinnin_title,tchinnin_typecode,tchinnin_statuscode,tchinnin_prioritycode," +
          "tchinnin_plannedstartdatetime,tchinnin_plannedenddatetime" +
          `&$filter=${encodeURIComponent(`_tchinnin_assetid_value eq ${assetId} and (${status})`)}&$orderby=tchinnin_plannedstartdatetime`,
      );
      const partsByWo = new Map<string, string[]>();
      for (const ids of chunks(rows.map((r) => String(r.tchinnin_vtgmnt_workorderid)))) {
        const lines = await dv.list<Row>(
          SETS.workOrderLine,
          `$select=_tchinnin_workorderid_value,_tchinnin_installedpartid_value&$filter=${encodeURIComponent(inFilter("tchinnin_workorderid", ids))}`,
        );
        for (const l of lines) {
          const wo = String(l._tchinnin_workorderid_value).toLowerCase();
          const part = str(l, "_tchinnin_installedpartid_value");
          if (part) partsByWo.set(wo, [...(partsByWo.get(wo) ?? []), part]);
        }
      }
      return rows.map((r) => toWorkOrder(r, partsByWo.get(String(r.tchinnin_vtgmnt_workorderid).toLowerCase()) ?? []));
    },

    async calendar(parkId, from, days) {
      const to = addDays(from, days - 1);
      const rows = await dv.list<Row>(
        SETS.calendarDay,
        "$select=tchinnin_calendardate,tchinnin_isopen,tchinnin_openingminute,tchinnin_closingminute" +
          `&$filter=${encodeURIComponent(`_tchinnin_parkid_value eq ${parkId} and tchinnin_calendardate ge ${from} and tchinnin_calendardate le ${to}`)}` +
          "&$orderby=tchinnin_calendardate",
      );
      return rows.map((r) => ({
        date: String(r.tchinnin_calendardate).slice(0, 10),
        isOpen: r.tchinnin_isopen === true,
        openingMinute: num(r, "tchinnin_openingminute"),
        closingMinute: num(r, "tchinnin_closingminute"),
      }));
    },

    downloadModel(assetTypeId) {
      return dv.downloadFile(SETS.assetType, assetTypeId, "tchinnin_modelfile");
    },
  };
  return repo;
}

function toRide(r: Row, types: Map<string, AssetType>): RideSummary {
  const typeId = String(r._tchinnin_assettypeid_value ?? "");
  const type = types.get(typeId.toLowerCase());
  return {
    id: String(r.tchinnin_vtgmnt_assetid),
    code: String(r.tchinnin_code),
    name: String(r.tchinnin_name),
    parkId: String(r._tchinnin_parkid_value ?? ""),
    parkName: String(r[`_tchinnin_parkid_value${FV}`] ?? ""),
    zoneName: (r[`_tchinnin_themedzoneid_value${FV}`] as string | undefined) ?? null,
    typeId,
    typeCode: type?.code ?? "",
    typeName: type?.name ?? String(r[`_tchinnin_assettypeid_value${FV}`] ?? ""),
    status: assetStatusLabel(num(r, "tchinnin_statuscode")),
    maxWear: num(r, "tchinnin_maxwearpercent"),
    criticalParts: num(r, "tchinnin_criticalpartcount"),
  };
}

export function toWorkOrder(r: Row, partIds: string[]): WorkOrderSummary {
  return {
    id: String(r.tchinnin_vtgmnt_workorderid),
    number: String(r.tchinnin_name ?? ""),
    title: String(r.tchinnin_title ?? ""),
    type: workOrderTypeLabel(num(r, "tchinnin_typecode")),
    status: workOrderStatusLabel(num(r, "tchinnin_statuscode")),
    priority: workOrderPriorityLabel(num(r, "tchinnin_prioritycode")),
    plannedStart: str(r, "tchinnin_plannedstartdatetime"),
    plannedEnd: str(r, "tchinnin_plannedenddatetime"),
    partIds,
  };
}
