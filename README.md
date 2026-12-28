# ប្រព័ន្ធគ្រប់គ្រងឃ្លាំងក្រុមហ៊ុនសំណង់

Web App សម្រាប់ឃ្លាំងធំរបស់ក្រុមហ៊ុនសំណង់៖ ស្តុកសម្ភារៈ ម៉ាស៊ីនខ្ចីប្រើ ការទិញ ការលក់ គម្រោង ការអនុម័ត និងគណនេយ្យ។ ប្រើបានជាភាសាខ្មែរ និងអង់គ្លេស លើកុំព្យូទ័រ និងទូរស័ព្ទ។

*A bilingual (Khmer/English) warehouse system for a construction company: materials, equipment, purchasing, sales, projects, approvals and double-entry accounting.*

## ដាក់ឲ្យដំណើរការលើ Vercel

1. ចូល [vercel.com/new](https://vercel.com/new) រួចជ្រើសរើស repository នេះ។ **កុំទាន់ចុច Deploy** បើអាចបន្ថែម Environment Variables មុន។
2. បន្ថែម Environment Variables ពីរនេះ៖

   | ឈ្មោះ | តម្លៃ |
   |---|---|
   | `AUTH_SECRET` | អក្សរចៃដន្យយ៉ាងតិច ៣២ តួ។ **សូមរក្សាទុកមួយច្បាប់** ព្រោះឯកសារ Backup បើកបានតែជាមួយលេខសម្ងាត់នេះ |
   | `CRON_SECRET` | អក្សរចៃដន្យមួយផ្សេងទៀត សម្រាប់ការងារប្រចាំថ្ងៃ |

3. ចុច Deploy។ លើកដំបូងនឹងបរាជ័យ ព្រោះមិនទាន់មានមូលដ្ឋានទិន្នន័យ។ នេះជារឿងធម្មតា។
4. ក្នុងគម្រោង Vercel បើកផ្ទាំង **Storage** រួចបង្កើត **Neon** (ជ្រើសតំបន់ **Singapore**) ហើយភ្ជាប់ជាមួយគម្រោង។ `DATABASE_URL` នឹងត្រូវបំពេញដោយស្វ័យប្រវត្តិ។
5. ក្នុងផ្ទាំង **Storage** ដដែល បង្កើត **Blob** ប្រភេទ **Private** (Singapore) ហើយភ្ជាប់។ វាទុករូបភាព ឯកសារភ្ជាប់ និង Backup រៀងរាល់យប់។
6. បើកផ្ទាំង **Deployments** រួចចុច **Redeploy**។ តារាងទិន្នន័យត្រូវបានបង្កើតដោយស្វ័យប្រវត្តិ។
7. បើកគេហទំព័រភ្លាមៗ។ លើកដំបូង ប្រព័ន្ធសួរឲ្យបង្កើតគណនី Admin។ អ្នកដែលបើកមុនគេនឹងក្លាយជា Admin។

បន្ទាប់មក ចូល **ការកំណត់** ដើម្បីបំពេញព័ត៌មានក្រុមហ៊ុន និង Logo, បញ្ចូលទិន្នន័យគំរូដើម្បីសាកល្បង (លុបចេញវិញបានដោយប៊ូតុងមួយ) ហើយចូល **អ្នកប្រើប្រាស់** ដើម្បីបង្កើតគណនីបុគ្គលិក។

## អ្នកប្រើប្រាស់

| តួនាទី | សិទ្ធិ |
|---|---|
| Warehouse Manager (Admin) | គ្រប់គ្រងទាំងអស់៖ អនុម័ត កែ លុប គណនេយ្យ បិទបញ្ជី Backup កំណត់ហេតុ |
| Warehouse Controller (Staff) | បញ្ចូលទិន្នន័យ។ ឯកសារត្រូវរង់ចាំ Admin អនុម័តទើបស្តុកប្រែប្រួល។ ការកែ ឬលុបត្រូវផ្ញើសំណើ។ មិនឃើញថ្លៃដើម និងចំណេញ |

## ច្បាប់សំខាន់ៗ

- ស្តុក និងបញ្ជីប្រែប្រួលតែពេល Admin អនុម័ត។ ស្តុកមិនអាចតិចជាងសូន្យ។
- ថ្លៃដើមគិតតាមមធ្យមថ្លឹងទម្ងន់ (weighted average)។
- រូបិយប័ណ្ណគោលគឺដុល្លារ។ អាចបញ្ចូលជារៀលតាមអត្រាប្តូរប្រាក់។
- ម៉ាស៊ីនមួយគ្រឿងមានលេខកូដ និង QR មួយ ហើយខ្ចីបានម្តងតែមួយកន្លែង។
- ឯកសារដែលអនុម័តហើយកែមិនបានទេ។ ត្រូវបង្វិលត្រឡប់ (reverse) ដោយមានមូលហេតុ។
- ពេលបិទបញ្ជី (ថ្ងៃ សប្តាហ៍ ខែ ឬកាលបរិច្ឆេទណាមួយ) គ្មានអ្នកណាអាចបន្ថែម ឬកែប្រតិបត្តិការមុនថ្ងៃនោះទេ។
- រាល់សកម្មភាពត្រូវកត់ត្រាក្នុងកំណត់ហេតុ (Audit)។

## Backup

ប្រព័ន្ធថតទិន្នន័យរៀងរាល់យប់ម៉ោង ១ (ម៉ោងភ្នំពេញ) និងរក្សាទុក ៩០ ថ្ងៃ។ Admin អាចទាញយកឯកសារ សាកល្បងស្តារ និងស្តារវិញក្នុង **ការកំណត់ → Backup**។ ការស្តារត្រូវការ `AUTH_SECRET` ដដែល។

## សម្រាប់អ្នកអភិវឌ្ឍន៍ (developers)

Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui, Prisma, PostgreSQL. Node.js 22 or newer.

```bash
cp .env.example .env        # fill in DATABASE_URL and AUTH_SECRET
npm install
npm run db:migrate && npm run db:seed
npm run dev
```

| Command | What it does |
|---|---|
| `npm test` | Unit tests |
| `npm run test:integration` | Business rules against `TEST_DATABASE_URL`, which is **emptied** |
| `npm run test:e2e` | Two people using the app in a browser; see the notes in `tests/e2e/run.mjs` |
| `npm run typecheck`, `npm run check:i18n` | Types; every text present in both languages |

```text
prisma/            schema, migrations (with database checks), basic records
src/app/           pages, printing, files, daily job
src/modules/       what each document, list and report contains
src/services/      the rules: stock, equipment, approvals, accounting, backup
src/components/    forms, tables, paper, charts
src/i18n/          Khmer and English texts
tests/             unit, integration, e2e
```
