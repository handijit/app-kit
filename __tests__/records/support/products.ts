import { defineRecord } from "@handijitcom/engine-kit";
import type {
  FieldMap,
  RecordClient,
  RecordImportReport,
  RecordImportRequest,
  RecordQuery,
  RowOf,
} from "@handijitcom/engine-kit";
import { vi } from "vitest";

import type { RecordFiles, RecordRow } from "../../../lib/records";

/**
 * The sample record the tests run the whole cycle on: a product with a field of every kind a
 * list, a form and an import meet.
 */
const PRODUCT_FIELDS = {
  name: {
    kind: "text",
    label: { term: "product.name" },
    required: true,
    maxLength: 60,
    search: true,
  },
  code: {
    kind: "code",
    label: "Ürün kodu",
    maxLength: 20,
    search: true,
    specName: "urun_kodu",
  },
  price: { kind: "number", scale: "kurus", label: "Satış fiyatı", min: 0 },
  stock: { kind: "number", scale: "qty4", label: "Stok" },
  shelf: { kind: "integer", label: "Raf", min: 1, max: 99 },
  vat: { kind: "number", scale: "pct2", label: "KDV" },
  category: {
    kind: "choice",
    label: "Kategori",
    options: [
      { value: "drink", label: "İçecek" },
      { value: "food", label: { term: "category.food" } },
    ],
  },
  active: { kind: "boolean", label: "Satışta", default: true },
  supplier: {
    kind: "ref",
    record: "supplier",
    display: "name",
    label: "Tedarikçi",
  },
  phone: { kind: "phone", label: "Telefon" },
  email: { kind: "email", label: "E-posta" },
  iban: { kind: "iban", label: "IBAN" },
  vkn: { kind: "vkn", label: "Vergi no" },
  tckn: { kind: "tckn", label: "T.C. kimlik no" },
  arrived: { kind: "date", label: "Geliş tarihi" },
  checked_at: { kind: "instant", label: "Sayım zamanı" },
  opens: { kind: "time-of-day", label: "Açılış saati" },
  note: {
    kind: "text",
    label: "Not",
    multiline: true,
    help: "Yalnız sizin göreceğiniz not.",
  },
  created_by: { kind: "text", label: "Ekleyen", readOnly: true },
} as const satisfies FieldMap;

type ProductFields = typeof PRODUCT_FIELDS;

/** The channels of the product record, as the page calls them. */
type Client = RecordClient<ProductFields>;

const PRODUCT = defineRecord({
  id: "product",
  module: "stok",
  class: "main",
  channel: "products",
  terms: { one: "product", many: "product.plural" },
  fields: PRODUCT_FIELDS,
  title: "name",
  rules: (row) =>
    row.category === "drink" && row.shelf !== null && row.shelf > 50
      ? [
          {
            field: "shelf",
            message:
              "İçecekler 50'den sonraki raflara konmaz; rafı değiştirin.",
          },
        ]
      : [],
  list: {
    columns: [
      { field: "name", width: 220 },
      { field: "code" },
      { field: "price" },
      { field: "category", sortable: false },
      { field: "supplier" },
    ],
    defaultSort: { field: "name", direction: "asc" },
    filters: [
      { id: "category", label: "Kategori", field: "category", kind: "choice" },
      { id: "active", label: "Satışta", field: "active", kind: "boolean" },
      { id: "price", label: "Fiyat", field: "price", kind: "range" },
      { id: "shelf", label: "Raf", field: "shelf", kind: "range" },
      { id: "vat", label: "KDV", field: "vat", kind: "range" },
      { id: "arrived", label: "Geliş", field: "arrived", kind: "date-range" },
      { id: "supplier", label: "Tedarikçi", field: "supplier", kind: "ref" },
    ],
  },
  import: {
    key: "code",
    headers: { name: ["ürün adı", "ad"], price: ["fiyat"] },
  },
  print: {
    list: true,
    detail: { template: "product" },
    label: { template: "shelf-label", fields: ["code", "name"] },
  },
  bulk: { update: ["category", "active"], remove: true },
});

/** The sector's words: what `useTerm` gives a product engine's screen. */
const TERMS: Readonly<Record<string, string>> = {
  product: "Ürün",
  "product.plural": "Ürünler",
  "product.acc": "ürünü",
  "product.name": "Ürün adı",
  "category.food": "Yiyecek",
};
const term = (key: string): string | undefined => TERMS[key];

type Row = RecordRow;

const at = (minute: number): string =>
  new Date(Date.UTC(2026, 10, 14, 9, minute)).toISOString();

/** A product row with every common column; the fields the test gives, the rest empty. */
const product = (
  id: string,
  values: Partial<
    Record<keyof ProductFields | "deleted_at" | `${string}__display`, unknown>
  >,
  version = 1
): Row =>
  ({
    id,
    version,
    created_at: at(0),
    updated_at: at(0),
    deleted_at: null,
    ...Object.fromEntries(
      Object.keys(PRODUCT_FIELDS).map((key) => [key, null])
    ),
    active: true,
    ...values,
  }) as Row;

const SEED: readonly Row[] = [
  product("p1", {
    name: "Çay 500 g",
    code: "U001",
    price: 12_550,
    category: "drink",
    supplier: "s1",
    supplier__display: "Rize Çay A.Ş.",
  }),
  product("p2", {
    name: "Ayran",
    code: "U002",
    price: 1_500,
    category: "drink",
    active: false,
  }),
  product("p3", {
    name: "Simit",
    code: "U003",
    price: 1_000,
    category: "food",
  }),
];

const refusal = (
  code: string,
  message: string,
  fields: { field: string; message: string }[] = []
) => ({
  ok: false as const,
  code,
  message,
  fields,
  details: {},
});

const compare =
  (sort: RecordQuery["sort"]) =>
  (a: Row, b: Row): number => {
    const field = sort?.field ?? "name";
    const left = a[field] ?? "";
    const right = b[field] ?? "";
    const order =
      typeof left === "number" && typeof right === "number"
        ? left - right
        : String(left).localeCompare(String(right), "tr");
    return sort?.direction === "desc" ? -order : order;
  };

const matches = (row: Row, query: RecordQuery): boolean => {
  if (
    (query.deleted ?? "exclude") === "only"
      ? row.deleted_at === null
      : row.deleted_at !== null
  )
    return false;
  const search = query.search?.toLocaleLowerCase("tr");
  if (
    search !== undefined &&
    ![row.name, row.code].some((value) =>
      String(value ?? "")
        .toLocaleLowerCase("tr")
        .includes(search)
    )
  )
    return false;
  for (const [id, value] of Object.entries(query.filters ?? {})) {
    const cell = row[id];
    if (Array.isArray(value)) {
      if (!value.includes(cell as string)) return false;
    } else if (typeof value === "boolean") {
      if (cell !== value) return false;
    } else if (typeof value === "object") {
      const { from, to } = value as {
        from?: number | string | null;
        to?: number | string | null;
      };
      if (
        from !== null &&
        from !== undefined &&
        (cell === null || (cell as number) < (from as number))
      )
        return false;
      if (
        to !== null &&
        to !== undefined &&
        (cell === null || (cell as number) > (to as number))
      )
        return false;
    }
  }
  return true;
};

/**
 * engine-kit's record channels over rows in memory, as the data process answers them: keyset
 * pages, the optimistic lock (`VERSION_CONFLICT`), the soft delete, a code unique among live
 * rows, bulk actions, the import's dry run and its batch, and the print model.
 */
const createProducts = (seed: readonly Row[] = SEED, pageSize = 2) => {
  let rows: Row[] = seed.map((row) => ({ ...row }));
  let next = rows.length + 1;
  const batches = new Map<number, string[]>();
  const find = (id: string): Row | undefined =>
    rows.find((row) => row.id === id);
  const write = (row: Row): Row => {
    rows = rows.map((item) => (item.id === row.id ? row : item));
    return row;
  };
  const importReport = (request: RecordImportRequest): RecordImportReport => {
    const column = (row: readonly unknown[], key: string): unknown => {
      const index = request.mapping[key];
      return index === null || index === undefined ? null : row[index];
    };
    const report = request.rows.map((cells, index) => {
      const name = column(cells, "name");
      const code = column(cells, "code");
      const issues =
        name === null || name === ""
          ? [{ field: "name", message: "Ürün adı boş." }]
          : [];
      const existing = rows.find(
        (row) => row.code === code && row.deleted_at === null
      );
      return {
        row: (request.firstRow ?? 2) + index,
        action:
          issues.length > 0
            ? ("error" as const)
            : existing === undefined
              ? ("create" as const)
              : ("update" as const),
        id: existing?.id ?? null,
        issues,
        warnings: [],
      };
    });
    return {
      createCount: report.filter((row) => row.action === "create").length,
      updateCount: report.filter((row) => row.action === "update").length,
      errorCount: report.filter((row) => row.action === "error").length,
      warningCount: 0,
      rows: report,
    };
  };
  const client = {
    list: vi.fn<Client["list"]>(async (query: RecordQuery) => {
      const found = rows
        .filter((row) => matches(row, query))
        .sort(compare(query.sort));
      const start =
        query.cursor === null || query.cursor === undefined
          ? 0
          : Number(query.cursor);
      const limit = Math.min(query.limit ?? pageSize, pageSize);
      return {
        rows: found.slice(start, start + limit) as RowOf<ProductFields>[],
        nextCursor: start + limit < found.length ? String(start + limit) : null,
        total: found.length,
      };
    }),
    get: vi.fn<Client["get"]>(async (id: string) => {
      const row = find(id);
      return row === undefined
        ? refusal("NOT_FOUND", "Kayıt bulunamadı.")
        : { ok: true as const, row: row as RowOf<ProductFields> };
    }),
    save: vi.fn<Client["save"]>(async (input: Record<string, unknown>) => {
      const code = input.code;
      if (
        typeof code === "string" &&
        rows.some(
          (row) =>
            row.code === code && row.id !== input.id && row.deleted_at === null
        )
      )
        return refusal("CONFLICT", "Bu kod başka bir üründe var.", [
          {
            field: "code",
            message: "Bu ürün kodu başka bir üründe var; başka bir kod yazın.",
          },
        ]);
      if (input.id === undefined) {
        const row = product(`p${String(next)}`, {
          ...input,
          created_by: "Ayşe",
        });
        next += 1;
        rows.push(row);
        return { ok: true as const, row: row as RowOf<ProductFields> };
      }
      const current = find(input.id as string) as Row;
      if (current.version !== input.version)
        return refusal("VERSION_CONFLICT", "Bu kayıt siz düzenlerken değişti.");
      return {
        ok: true as const,
        row: write({
          ...current,
          ...input,
          version: current.version + 1,
        } as Row) as RowOf<ProductFields>,
      };
    }),
    remove: vi.fn<Client["remove"]>(
      async ({ id, version }: { id: string; version: number }) => {
        const current = find(id) as Row;
        if (current.version !== version)
          return refusal("VERSION_CONFLICT", "Bu kayıt siz silerken değişti.");
        return {
          ok: true as const,
          row: write({
            ...current,
            deleted_at: at(30),
            version: version + 1,
          } as Row) as RowOf<ProductFields>,
        };
      }
    ),
    restore: vi.fn<Client["restore"]>(
      async ({ id, version }: { id: string; version: number }) => {
        const current = find(id) as Row;
        if (current.version !== version)
          return refusal("VERSION_CONFLICT", "Bu kayıt değişti.");
        return {
          ok: true as const,
          row: write({
            ...current,
            deleted_at: null,
            version: version + 1,
          } as Row) as RowOf<ProductFields>,
        };
      }
    ),
    bulkUpdate: vi.fn<Client["bulkUpdate"]>(
      async ({
        items,
        patch,
      }: {
        items: readonly { id: string; version: number }[];
        patch: Record<string, unknown>;
      }) => {
        for (const item of items) {
          const current = find(item.id) as Row;
          write({ ...current, ...patch, version: current.version + 1 } as Row);
        }
        return { ok: true as const, changed: items.length, skipped: [] };
      }
    ),
    bulkRemove: vi.fn<Client["bulkRemove"]>(
      async ({
        items,
      }: {
        items: readonly { id: string; version: number }[];
      }) => {
        const skipped: { id: string; code: string; message: string }[] = [];
        for (const item of items) {
          const current = find(item.id) as Row;
          if (current.version !== item.version)
            skipped.push({
              id: item.id,
              code: "VERSION_CONFLICT",
              message: "Değişti.",
            });
          else
            write({
              ...current,
              deleted_at: at(31),
              version: item.version + 1,
            } as Row);
        }
        return {
          ok: true as const,
          changed: items.length - skipped.length,
          skipped,
        };
      }
    ),
    export: vi.fn<Client["export"]>(async (query: RecordQuery) => ({
      name: "Ürünler",
      columns: [{ header: "Ürün adı", kind: "text" as const }],
      rows: rows
        .filter((row) => matches(row, query))
        .map((row) => [row.name as string]),
    })),
    importPreview: vi.fn<Client["importPreview"]>(
      async (request: RecordImportRequest) => importReport(request)
    ),
    importCommit: vi.fn<Client["importCommit"]>(
      async (request: RecordImportRequest) => {
        const report = importReport(request);
        if (report.errorCount > 0)
          return {
            ...refusal("HAS_ERRORS", "Dosyada hatalı satırlar var."),
            report,
          };
        const ids: string[] = [];
        for (const cells of request.rows) {
          const values = Object.fromEntries(
            Object.entries(request.mapping)
              .filter(([, index]) => index !== null)
              .map(([key, index]) => [key, cells[index as number]])
          );
          const row = product(`p${String(next)}`, values);
          next += 1;
          rows.push(row);
          ids.push(row.id);
        }
        batches.set(7, ids);
        return { ok: true as const, batchId: 7, report };
      }
    ),
    importUndo: vi.fn<Client["importUndo"]>(async (batchId: number) => {
      const ids = batches.get(batchId) ?? [];
      rows = rows.filter((row) => !ids.includes(row.id));
      return { ok: true as const, done: ids.length, skipped: [] };
    }),
    print: vi.fn<Client["print"]>(
      async (request: {
        kind: "list" | "detail" | "label";
        id?: string;
        ids?: readonly string[];
      }) => ({
        kind: request.kind,
        template:
          request.kind === "list"
            ? null
            : request.kind === "detail"
              ? "product"
              : "shelf-label",
        fields: ["name"],
        rows: (request.kind === "list"
          ? rows
          : rows.filter(
              (row) =>
                row.id === request.id || request.ids?.includes(row.id) === true
            )) as RowOf<ProductFields>[],
      })
    ),
  } satisfies Client;
  return {
    client: client as unknown as RecordClient,
    calls: client,
    rows: () => rows,
    /** Someone else changes a row meanwhile (another window): its version moves on. */
    touch: (id: string, values: Partial<Row>) => {
      const current = find(id) as Row;
      write({ ...current, ...values, version: current.version + 1 } as Row);
    },
  };
};

/** Main's side of the files: the dialogs answer with what the test sets. */
const createFiles = () => ({
  pickImport: vi.fn<NonNullable<RecordFiles["pickImport"]>>(async () => ({
    fileName: "urunler.xlsx",
    headers: ["Ürün adı", "Ürün kodu", "Fiyat"],
    rows: [
      ["Su 1 L", "U010", 500],
      ["Gazoz", "U011", 900],
    ],
  })),
  saveExport: vi.fn<NonNullable<RecordFiles["saveExport"]>>(async () => ({
    fileName: "urunler.xlsx",
  })),
  print: vi.fn<NonNullable<RecordFiles["print"]>>(async () => undefined),
});

export type { ProductFields };
export { createFiles, createProducts, product, PRODUCT, term, TERMS };
