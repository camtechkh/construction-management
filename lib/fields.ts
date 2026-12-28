// The editable fields of each kind of record. Forms, validation, change
// requests and the before/after comparison are all driven by this list.
export type Entity = "material" | "movement" | "tool" | "loan" | "project";
export type Value = string | number | null;
export type Values = Record<string, Value>;

export type Field = {
  key: string;
  label: string;
  type: "text" | "number" | "date" | "textarea" | "project" | "photo";
  required?: boolean;
  positive?: boolean;
  hint?: string;
  suggest?: "material_categories" | "tool_categories" | "units" | "brands" | "suppliers";
};

export const ENTITY_LABEL: Record<Entity, string> = {
  material: "សម្ភារៈ",
  movement: "ប្រតិបត្តិការស្តុក",
  tool: "គ្រឿងម៉ូទ័រ",
  loan: "ការយកគ្រឿងម៉ូទ័រប្រើ",
  project: "ការដ្ឋាន",
};

/** Everything that can appear in the activity log. */
export const ENTITY_NAMES: Record<string, string> = {
  ...ENTITY_LABEL,
  closing: "បិទបញ្ជី",
  user: "អ្នកប្រើ",
  settings: "ការកំណត់",
};

export const isEntity = (v: string): v is Entity => v in ENTITY_LABEL;

const note: Field = { key: "note", label: "កំណត់ចំណាំ", type: "textarea" };

const photo: Field = { key: "photo_id", label: "រូបភាព", type: "photo" };

const FIELDS: Record<Entity, Field[]> = {
  material: [
    photo,
    { key: "code", label: "លេខកូដ", type: "text", required: true },
    { key: "name", label: "ឈ្មោះសម្ភារៈ", type: "text", required: true },
    { key: "category", label: "ប្រភេទ", type: "text", suggest: "material_categories" },
    { key: "brand", label: "ម៉ាក", type: "text", suggest: "brands" },
    { key: "spec", label: "ទំហំ / លក្ខណៈបច្ចេកទេស", type: "text", hint: "ឧ. 50kg, 12mm x 11.7m" },
    { key: "barcode", label: "បាកូដ (Barcode)", type: "text" },
    { key: "unit", label: "ឯកតា", type: "text", required: true, suggest: "units", hint: "ឧ. បាវ, គីឡូ, ដើម, ម៉ែត្រ" },
    { key: "min_qty", label: "ចំនួនអប្បបរមា", type: "number", required: true, hint: "ប្រព័ន្ធនឹងព្រមាន ពេលស្តុកនៅសល់ស្មើ ឬតិចជាងនេះ" },
    { key: "cost_price", label: "តម្លៃទិញ ($)", type: "number" },
    { key: "sale_price", label: "តម្លៃលក់ ($)", type: "number" },
    { key: "supplier", label: "អ្នកផ្គត់ផ្គង់", type: "text", suggest: "suppliers" },
    { key: "origin", label: "ប្រទេសផលិត", type: "text" },
    { key: "location", label: "ទីតាំងក្នុងឃ្លាំង", type: "text" },
    { key: "note", label: "ការពិពណ៌នា", type: "textarea" },
  ],
  movement: [
    { key: "date", label: "កាលបរិច្ឆេទ", type: "date", required: true },
    { key: "qty", label: "ចំនួន", type: "number", required: true, positive: true },
    { key: "unit_price", label: "តម្លៃឯកតា ($)", type: "number" },
    { key: "project_id", label: "ការដ្ឋាន", type: "project" },
    { key: "person", label: "អ្នកផ្គត់ផ្គង់ / អ្នកទទួល", type: "text" },
    { key: "ref_no", label: "លេខវិក្កយបត្រ / ប័ណ្ណ", type: "text" },
    note,
  ],
  tool: [
    photo,
    { key: "code", label: "លេខកូដសម្គាល់", type: "text", required: true },
    { key: "name", label: "ឈ្មោះគ្រឿងម៉ូទ័រ", type: "text", required: true },
    { key: "category", label: "ប្រភេទ", type: "text", suggest: "tool_categories" },
    { key: "brand", label: "ម៉ាក", type: "text" },
    { key: "model", label: "ម៉ូដែល", type: "text" },
    { key: "serial_no", label: "លេខស៊េរី (Serial No.)", type: "text" },
    { key: "location", label: "ទីតាំងក្នុងឃ្លាំង", type: "text" },
    note,
  ],
  loan: [
    { key: "borrower", label: "អ្នកយកប្រើ", type: "text", required: true },
    { key: "phone", label: "លេខទូរស័ព្ទ", type: "text" },
    { key: "project_id", label: "ការដ្ឋាន", type: "project" },
    { key: "out_date", label: "ថ្ងៃបើកចេញ", type: "date", required: true },
    { key: "due_date", label: "ថ្ងៃត្រូវប្រគល់វិញ", type: "date" },
    note,
    { key: "returned_date", label: "ថ្ងៃប្រគល់វិញ", type: "date", required: true },
    { key: "return_note", label: "កំណត់ចំណាំពេលប្រគល់", type: "textarea" },
  ],
  project: [
    { key: "name", label: "ឈ្មោះការដ្ឋាន", type: "text", required: true },
    { key: "location", label: "ទីតាំង", type: "text" },
    note,
  ],
};

export function fieldsFor(entity: Entity, row?: { type?: string; returned_date?: string | null }): Field[] {
  const fields = FIELDS[entity];
  if (entity === "movement") {
    return fields
      .filter((f) => (f.key === "unit_price" ? row?.type === "in" : f.key === "project_id" ? row?.type === "out" : true))
      .map((f) => (f.key === "person" ? { ...f, label: row?.type === "in" ? "អ្នកផ្គត់ផ្គង់" : "អ្នកទទួល" } : f));
  }
  if (entity === "loan" && !row?.returned_date) return fields.filter((f) => !f.key.startsWith("return"));
  return fields;
}

/** On first entry the code may be left blank: the system then assigns one. */
export function fieldsForNew(entity: Entity): Field[] {
  return fieldsFor(entity).map((f) =>
    f.key === "code" ? { ...f, required: false, hint: "ទុកទទេ ដើម្បីឱ្យប្រព័ន្ធបង្កើតលេខកូដស្វ័យប្រវត្តិ" } : f,
  );
}
