import { useRef, useState } from 'react';
import { ImagePlus, X } from 'lucide-react';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 750 * 1024; // 750 KB
const MAX_FILES = 3;

export default function ImageUploader({ label = 'Photos (optional)', value = [], onChange }) {
  const inputRef = useRef(null);
  const [uploadError, setUploadError] = useState('');

  async function handleFilesSelected(e) {
    setUploadError('');
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    if (value.length + files.length > MAX_FILES) {
      setUploadError(`You can attach up to ${MAX_FILES} images.`);
      e.target.value = '';
      return;
    }

    const nextItems = [];
    for (const file of files) {
      if (!ALLOWED_TYPES.includes(file.type)) {
        setUploadError(`"${file.name}" must be JPEG, PNG, or WebP.`);
        continue;
      }
      if (file.size > MAX_BYTES) {
        setUploadError(`"${file.name}" exceeds the 750 KB limit.`);
        continue;
      }

      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read image file'));
        reader.readAsDataURL(file);
      });

      nextItems.push({
        fileName: file.name,
        sizeBytes: file.size,
        dataUrl,
      });
    }

    if (nextItems.length > 0) {
      onChange([...value, ...nextItems]);
    }
    e.target.value = '';
  }

  function handleRemove(index) {
    onChange(value.filter((_, idx) => idx !== index));
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <label className="label mb-0">{label}</label>
        <span className="text-[11px] text-slate-400">
          Up to {MAX_FILES} images · JPEG/PNG/WebP · Max 750 KB each
        </span>
      </div>

      {value.length > 0 && (
        <div className="grid grid-cols-3 gap-3">
          {value.map((img, idx) => (
            <div
              key={`${img.fileName}-${idx}`}
              className="relative aspect-[4/3] rounded-xl overflow-hidden border border-surface-border bg-cream group"
            >
              <img src={img.dataUrl} alt={img.fileName} className="w-full h-full object-cover" />
              <button
                type="button"
                onClick={() => handleRemove(idx)}
                aria-label={`Remove ${img.fileName}`}
                className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-slate-900/75 text-white flex items-center justify-center hover:bg-red-600 transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
              <span className="absolute bottom-0 inset-x-0 bg-slate-900/60 text-white text-[10px] px-2 py-0.5 truncate">
                {img.fileName}
              </span>
            </div>
          ))}
        </div>
      )}

      {value.length < MAX_FILES && (
        <div>
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            onChange={handleFilesSelected}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="w-full py-3 px-4 rounded-xl border-2 border-dashed border-surface-border hover:border-brand/50 hover:bg-primary-50/40 text-xs font-semibold text-slate-600 flex items-center justify-center gap-2 transition-colors"
          >
            <ImagePlus className="w-4 h-4 text-brand" />
            Click to attach produce images ({value.length}/{MAX_FILES})
          </button>
        </div>
      )}

      {uploadError && <p className="text-xs text-red-600 font-medium">{uploadError}</p>}
    </div>
  );
}
