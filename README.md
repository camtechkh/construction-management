# ឃ្លាំងសំណង់

កម្មវិធី Web សម្រាប់គ្រប់គ្រងឃ្លាំងក្រុមហ៊ុនសំណង់៖ ស្តុកសម្ភារៈ (ចូល / ចេញ) ការលក់ (វិក្កយបត្រ អតិថិជន ចំណូល ចំណាយ) និងគ្រឿងម៉ូទ័រ (បើកចេញប្រើ រួចប្រគល់វិញ តាមលេខកូដរៀងៗខ្លួន)។

## ដាក់ឱ្យដំណើរការលើ Vercel

1. ចូល [vercel.com/new](https://vercel.com/new) រួច Import repository នេះ។
2. មុនចុច Deploy បើក **Environment Variables** រួចបន្ថែម៖
   - `ADMIN_USERNAME` ឧ. `admin`
   - `ADMIN_PASSWORD` ពាក្យសម្ងាត់យ៉ាងតិច 8 តួ
3. ចុច **Deploy**។ ពេលនេះទំព័រចូលគណនីនឹងប្រាប់ថា មិនទាន់ភ្ជាប់ Database។
4. ក្នុង Project បើកផ្ទាំង **Storage** រួចបង្កើត Database **Neon** ហើយ Connect ជាមួយ Project នេះ។ **ជ្រើសរើស Region សិង្ហបុរី (Singapore)** ព្រោះកម្មវិធីនេះដំណើរការនៅសិង្ហបុរីដែរ។ បើ Database នៅឆ្ងាយ ប្រព័ន្ធនឹងយឺត។ ទុក Connection Name (prefix) ឱ្យនៅទទេ ដើម្បីឱ្យអថេរមានឈ្មោះ `DATABASE_URL`។
5. បើក **Deployments** ចុច `…` លើ Deployment ចុងក្រោយ រួចចុច **Redeploy**។ តារាង និងគណនី Admin នឹងត្រូវបង្កើតដោយស្វ័យប្រវត្តិ។
6. ចូលគណនី Admin បើក **ការកំណត់** ដើម្បីបំពេញព័ត៌មានក្រុមហ៊ុន និងអាប់ឡូត Logo។ នៅទំព័រដដែល មានប៊ូតុង **បញ្ចូលទិន្នន័យគំរូ** សម្រាប់សាកល្បង និង **លុបទិន្នន័យគំរូ** មុនប្រើពិតប្រាកដ។
7. បើក **អ្នកប្រើប្រាស់** រួចបង្កើតគណនី Staff។

`ADMIN_PASSWORD` ប្រើតែម្ដង សម្រាប់បង្កើតគណនីដំបូង។ ក្រោយមកប្ដូរពាក្យសម្ងាត់ក្នុង **ការកំណត់**។

## សិទ្ធិអ្នកប្រើ

| | Admin | Staff |
|---|---|---|
| លក់ទំនិញ កត់ត្រាចំណូល ចំណាយ បញ្ចូលសម្ភារៈ គ្រឿងម៉ូទ័រ ការដ្ឋាន ចេញ ចូល ប្រគល់វិញ | បាន | បាន |
| កែ ឬលុបទិន្នន័យដែលបានបញ្ចូល | បានភ្លាម | ត្រូវផ្ញើសំណើ ហើយរង់ចាំ Admin អនុម័ត |
| រាប់ស្តុក, កត់ត្រាម៉ាស៊ីនបាត់ក្រៅពេលប្រគល់ | បាន | មិនបាន |
| បិទបញ្ជី, បើកបញ្ជីវិញ, ព័ត៌មានក្រុមហ៊ុន Logo និងទិន្នន័យគំរូ | បាន | មើលរបាយការណ៍បាន តែបិទមិនបាន |
| មើលថ្លៃដើមលក់ និងប្រាក់ចំណេញក្នុងរបាយការណ៍ | បាន | មិនបាន |
| អ្នកប្រើប្រាស់, តាមដានសកម្មភាព | បាន | មិនបាន |

## For developers

Next.js (App Router), Postgres through `pg`, Tailwind. Needs Node 20.9+ and a Postgres database.

```bash
cp .env.example .env.local   # fill in DATABASE_URL and ADMIN_PASSWORD
npm install
node --env-file=.env.local scripts/migrate.mjs
npm run dev
```

- `migrations/` holds numbered SQL files. `npm run build` applies new ones first, so add a file rather than editing an applied one. Vercel preview builds do this too: give previews their own Neon branch.
- `lib/fields.ts` lists the editable fields of every record; forms, validation and change requests follow it.
- `lib/changes.ts` `applyChange` is the only path for corrections, whether by an admin or through an approved request.
- `lib/reports.ts` defines every exportable list; paper (A4/A5), picture, PDF and Excel output all read from it.
- Khmer text is the translation key; `lib/en.ts` holds the English. `npm run check` type-checks and reports texts without English.
- Rows made by the sample data button have `sample = true`. A new table with sample rows needs that column and a step in `removeSample` (`lib/sample.ts`).
- The lines of an invoice are `movements` rows with an `invoice_id`; the view `invoice_totals` adds them up. After changing any part of an invoice, call `checkInvoice`.
- `cash` holds money in and out. Kind `purchase` (paying for stock) never counts against profit, because goods become a cost when they are sold.
- A closing locks stock movements, invoices and cash entries dated on or before its last day. Every write to them must call `assertOpen` first.
- `vercel.json` pins functions to Singapore (`sin1`). Keep the database in the same region.
- `materials.qty` is a running balance. Change it only together with a row in `movements`.
