import React, { useState, useRef } from 'react';

export default function ResumeUploader({ onParsed }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const dropRef = useRef();

  const uploadFile = async (file) => {
    setError(null);
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const data = reader.result.split(',')[1]; // base64
      setLoading(true);
      try {
        const res = await fetch('http://localhost:8001/api/resume/parse', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ resumeFile: { filename: file.name, data }, tts: false })
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Parse failed');
        onParsed(json);
      } catch (e) {
        console.error('Resume upload failed', e);
        setError(e.message || String(e));
      } finally {
        setLoading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const file = e.dataTransfer?.files?.[0];
    if (file) uploadFile(file);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  return (
    <div className="p-4 bg-[rgba(255,255,255,0.02)] rounded">
      <h3 className="mb-2 font-semibold">Upload your resume (file only)</h3>
      <div
        ref={dropRef}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        className="border-2 border-dashed p-6 text-center rounded cursor-pointer"
        onClick={() => document.getElementById('resume-file-input').click()}
      >
        <div className="text-sm mb-2">Drag & drop a PDF, TXT or MD file here, or click to select</div>
        <div className="text-xs text-muted">Only file uploads are accepted — paste is disabled.</div>
        <input id="resume-file-input" type="file" accept=".pdf,.txt,.md" style={{ display: 'none' }} onChange={(e) => uploadFile(e.target.files[0])} disabled={loading} />
      </div>
      <div className="flex gap-2 mt-3 items-center">
        {loading && <div className="text-sm">Uploading & parsing...</div>}
        {error && <div className="text-red-400">{error}</div>}
      </div>
    </div>
  );
}
