import React from 'react';
import { Link } from 'wouter';

export default function LandingPage() {
  return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--bg-primary)' }}>
      <div className="text-center p-8">
        <h1 className="text-3xl font-bold mb-4">Lana AI — Virtual Interviewer</h1>
        <p className="mb-6">Practice job interviews with a realistic avatar.</p>
        <div className="space-x-4">
          <Link href="/demo" className="px-4 py-2 bg-blue-600 text-white rounded">Try Demo</Link>
          <Link href="/agent" className="px-4 py-2 border rounded">Open Avatar</Link>
        </div>
      </div>
    </div>
  );
}
