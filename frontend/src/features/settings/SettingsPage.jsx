import React from 'react';

/**
 * System and model preferences page.
 */
export default function SettingsPage() {
  return (
    <div>
      <h2 className="text-2xl font-bold tracking-tight mb-4 select-none">Configuration Settings</h2>
      <p className="text-muted-foreground text-sm select-none">
        Configure Gemini models, webhook secrets, and custom rules.
      </p>
    </div>
  );
}
