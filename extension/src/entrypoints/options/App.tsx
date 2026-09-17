import { useEffect, useState, type FormEvent } from 'react';

import { getBackendUrl, setBackendUrl } from '../../lib/settings';

export default function App() {
  const [backendUrl, setUrl] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    getBackendUrl().then(setUrl);
  }, []);

  async function save(event: FormEvent) {
    event.preventDefault();
    await setBackendUrl(backendUrl);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2000);
  }

  return (
    <main className="mx-auto max-w-xl p-6">
      <h1 className="mb-4 text-xl font-semibold">Lighthouse settings</h1>
      <form onSubmit={save} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-sm font-medium">
          Backend URL
          <input
            type="url"
            required
            value={backendUrl}
            onChange={(event) => setUrl(event.target.value)}
            className="rounded-md border border-slate-300 px-3 py-2 font-normal"
          />
        </label>
        <div className="flex items-center gap-3">
          <button
            type="submit"
            className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white"
          >
            Save
          </button>
          {saved && <span className="text-sm text-green-700">Saved</span>}
        </div>
      </form>
    </main>
  );
}
