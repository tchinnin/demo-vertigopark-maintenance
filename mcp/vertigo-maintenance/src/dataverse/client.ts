/**
 * Client minimal de la Web API Dataverse (v9.2), utilisé avec le jeton de
 * l'utilisateur (on-behalf-of). Le mapping des colonnes vit dans
 * src/repository.ts : ce client ne connaît que HTTP et OData.
 * Repris du serveur MCP NovaezhOps (Novaezh/operations, mcp/NovaezhOps).
 */

export class DataverseError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
    this.name = "DataverseError";
  }
}

export interface BatchOperation {
  method: "POST" | "PATCH" | "DELETE";
  /** Chemin relatif à /api/data/v9.2, par exemple "tchinnin_vtgmnt_workorders". */
  path: string;
  body?: Record<string, unknown>;
}

export interface DataverseClient {
  list<T>(entitySet: string, query?: string): Promise<T[]>;
  get<T>(entitySet: string, id: string, query?: string): Promise<T>;
  create(entitySet: string, body: Record<string, unknown>): Promise<string>;
  update(entitySet: string, id: string, body: Record<string, unknown>): Promise<void>;
  remove(entitySet: string, id: string): Promise<void>;
  /**
   * Exécute toutes les opérations dans un seul changeset : tout passe ou rien.
   * L'opération n (à partir de 1) peut être référencée par "$n" dans un @odata.bind.
   * Renvoie les ids des enregistrements créés (en-têtes OData-EntityId), dans l'ordre.
   */
  batch(ops: BatchOperation[]): Promise<string[]>;
  /** Contenu binaire d'une colonne Fichier (GET …/<colonne>/$value). */
  downloadFile(entitySet: string, id: string, column: string): Promise<Uint8Array>;
}

export interface DataverseClientOptions {
  baseUrl: string;
  getToken: () => Promise<string>;
  fetch?: typeof fetch;
  maxRetries?: number;
}

const API = "/api/data/v9.2";
const MAX_PAGES = 50;

export function createDataverseClient(opts: DataverseClientOptions): DataverseClient {
  const doFetch = opts.fetch ?? fetch;
  const maxRetries = opts.maxRetries ?? 3;
  const root = `${opts.baseUrl.replace(/\/+$/, "")}${API}`;

  async function request(url: string, init: RequestInit = {}, attempt = 0): Promise<Response> {
    const token = await opts.getToken();
    const res = await doFetch(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
        "OData-MaxVersion": "4.0",
        "OData-Version": "4.0",
        Prefer: 'odata.include-annotations="OData.Community.Display.V1.FormattedValue"',
        ...(init.body && typeof init.body === "string" && !String(init.body).startsWith("--")
          ? { "Content-Type": "application/json" }
          : {}),
        ...(init.headers as Record<string, string> | undefined),
      },
    });
    if ((res.status === 429 || res.status === 503) && attempt < maxRetries) {
      const retryAfter = Number(res.headers.get("Retry-After")) || 2 ** attempt;
      await new Promise((r) => setTimeout(r, Math.min(retryAfter, 30) * 1000));
      return request(url, init, attempt + 1);
    }
    if (!res.ok) {
      let message = `${res.status} ${res.statusText}`;
      let code: string | undefined;
      try {
        const body = (await res.json()) as { error?: { message?: string; code?: string } };
        message = body.error?.message ?? message;
        code = body.error?.code;
      } catch {
        /* corps non JSON */
      }
      throw new DataverseError(message, res.status, code);
    }
    return res;
  }

  const entityUrl = (set: string, id: string) => `${root}/${set}(${id})`;

  return {
    async list<T>(entitySet: string, query = "") {
      const out: T[] = [];
      let url: string | undefined = `${root}/${entitySet}${query ? `?${query}` : ""}`;
      for (let page = 0; url && page < MAX_PAGES; page++) {
        const res = await request(url, { headers: { Prefer: 'odata.maxpagesize=500,odata.include-annotations="OData.Community.Display.V1.FormattedValue"' } });
        const body = (await res.json()) as { value: T[]; "@odata.nextLink"?: string };
        out.push(...body.value);
        url = body["@odata.nextLink"];
      }
      return out;
    },

    async get<T>(entitySet: string, id: string, query = "") {
      const res = await request(`${entityUrl(entitySet, id)}${query ? `?${query}` : ""}`);
      return (await res.json()) as T;
    },

    async create(entitySet, body) {
      const res = await request(`${root}/${entitySet}`, { method: "POST", body: JSON.stringify(body) });
      const location = res.headers.get("OData-EntityId") ?? "";
      const id = /\(([0-9a-f-]{36})\)/i.exec(location)?.[1];
      if (!id) throw new DataverseError("Identifiant de l'enregistrement créé introuvable", res.status);
      return id;
    },

    async update(entitySet, id, body) {
      await request(entityUrl(entitySet, id), {
        method: "PATCH",
        body: JSON.stringify(body),
        headers: { "If-Match": "*" },
      });
    },

    async remove(entitySet, id) {
      await request(entityUrl(entitySet, id), { method: "DELETE" });
    },

    async batch(ops) {
      if (ops.length === 0) return [];
      const batchId = `batch_${crypto.randomUUID()}`;
      const changesetId = `changeset_${crypto.randomUUID()}`;
      const parts = ops.map((op, i) =>
        [
          `--${changesetId}`,
          "Content-Type: application/http",
          "Content-Transfer-Encoding: binary",
          `Content-ID: ${i + 1}`,
          "",
          `${op.method} ${root}/${op.path} HTTP/1.1`,
          "Content-Type: application/json",
          ...(op.method === "PATCH" ? ["If-Match: *"] : []),
          "",
          op.body ? JSON.stringify(op.body) : "",
        ].join("\r\n"),
      );
      const payload = [
        `--${batchId}`,
        `Content-Type: multipart/mixed; boundary=${changesetId}`,
        "",
        ...parts,
        `--${changesetId}--`,
        `--${batchId}--`,
        "",
      ].join("\r\n");
      const res = await request(`${root}/$batch`, {
        method: "POST",
        body: payload,
        headers: { "Content-Type": `multipart/mixed; boundary=${batchId}` },
      });
      const text = await res.text();
      const failed = /HTTP\/1\.1 (4\d\d|5\d\d)[^\r\n]*/.exec(text);
      if (failed) {
        const msg = /"message"\s*:\s*"([^"]+)"/.exec(text)?.[1] ?? failed[0];
        throw new DataverseError(`Lot annulé : ${msg}`, Number(failed[1]));
      }
      return [...text.matchAll(/OData-EntityId:\s*\S*\(([0-9a-f-]{36})\)/gi)].map((m) => m[1]!);
    },

    async downloadFile(entitySet, id, column) {
      const res = await request(`${entityUrl(entitySet, id)}/${column}/$value`, {
        headers: { Accept: "application/octet-stream" },
      });
      return new Uint8Array(await res.arrayBuffer());
    },
  };
}
