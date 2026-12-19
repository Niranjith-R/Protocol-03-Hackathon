import React from 'react';
import { X, ShieldCheck } from 'lucide-react';
import { AssetEntry } from '../types/assets';

interface AttributionModalProps {
  open: boolean;
  assets: AssetEntry[];
  onClose: () => void;
}

export const AttributionModal: React.FC<AttributionModalProps> = ({ open, assets, onClose }) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4">
      <div className="flex max-h-[82vh] w-full max-w-3xl flex-col rounded-lg border border-stone-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-stone-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <h2 className="text-sm font-semibold text-zinc-900">
              Local Asset Library &amp; Licences ({assets.length} CC0 Assets)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-zinc-500 hover:bg-stone-100 hover:text-zinc-900"
            aria-label="Close attribution dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-4">
          <p className="mb-3 text-xs text-zinc-600">
            Default-scene models and bundled starter materials are stored locally in{' '}
            <code className="rounded bg-stone-100 px-1 py-0.5 font-mono text-[11px]">public/assets/</code> for instant
            startup; additional Poly Haven models, materials, and HDRIs stream on demand from their source links.
          </p>
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-stone-200 text-zinc-500">
                <th className="py-2 pr-3 font-medium">Name</th>
                <th className="py-2 pr-3 font-medium">Category</th>
                <th className="py-2 pr-3 font-medium">Provider</th>
                <th className="py-2 pr-3 font-medium">Storage</th>
                <th className="py-2 font-medium">Licence / Link</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {assets.map((a) => (
                <tr key={a.id}>
                  <td className="py-1.5 pr-3 font-medium text-zinc-900">{a.name}</td>
                  <td className="py-1.5 pr-3 capitalize text-zinc-600">{a.category}</td>
                  <td className="py-1.5 pr-3 text-zinc-600">{a.provider}</td>
                  <td className="py-1.5 pr-3 text-zinc-500">
                    {a.storage === 'remote' ? 'Cloud link' : 'Local'}
                  </td>
                  <td className="py-1.5 font-medium text-emerald-700">
                    {a.sourceUrl ? (
                      <a
                        href={a.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="underline decoration-emerald-300 underline-offset-2 hover:text-emerald-900"
                      >
                        {a.license}
                      </a>
                    ) : (
                      a.license
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
