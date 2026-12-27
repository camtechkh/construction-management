import Link from "@/components/link";

export default function NotFound() {
  return (
    <div className="card">
      <h1>រកមិនឃើញទំព័រនេះ</h1>
      <p className="my-3">ទិន្នន័យនេះប្រហែលជាត្រូវបានលុប។</p>
      <Link className="btn" href="/">ត្រឡប់ទៅទំព័រដើម</Link>
    </div>
  );
}
