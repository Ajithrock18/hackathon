import React from 'react';
import ResumeUploader from '../components/ResumeUploader';

export default function VirtualGenet() {
  const handleParsed = (data) => {
    try {
      console.log('Parsed resume data:', data);
      if (data && data.sessionId) {
        // Store the parsed payload briefly in sessionStorage so Chatbot can pick it up after redirect
        sessionStorage.setItem(`resume_parse_${data.sessionId}`, JSON.stringify(data));
  // Redirect to the agent page with sessionId and autoStart flag
  window.location.href = `/agent?sessionId=${encodeURIComponent(data.sessionId)}&autoStart=1`;
        return;
      }
      alert('Resume parsed but no sessionId returned. Check console for details.');
    } catch (e) {
      console.error('handleParsed error', e);
      alert('Failed to handle parsed resume');
    }
  };

  return (
    <div className="max-w-3xl mx-auto p-6">
      <h1 className="text-2xl font-bold mb-4">Virtual Genet - Resume Upload</h1>
      <ResumeUploader onParsed={handleParsed} />
    </div>
  );
}
