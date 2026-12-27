"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="card">
      <h1>មានបញ្ហាក្នុងប្រព័ន្ធ</h1>
      <p className="my-3">ទិន្នន័យចុងក្រោយអាចមិនទាន់បានរក្សាទុក។ សូមពិនិត្យបញ្ជី មុនបញ្ចូលម្ដងទៀត។</p>
      <button className="btn" onClick={reset}>សាកម្ដងទៀត</button>
    </div>
  );
}
