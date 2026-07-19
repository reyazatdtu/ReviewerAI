import React from 'react';

/**
 * Reusable Select primitive.
 */
export const Select = React.forwardRef(({ className = '', options = [], error = '', ...props }, ref) => {
  return (
    <div className="w-full">
      <select
        ref={ref}
        className={`flex h-10 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${
          error ? 'border-destructive focus-visible:ring-destructive' : ''
        } ${className}`}
        {...props}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {error && <span className="text-xs text-destructive mt-1 block">{error}</span>}
    </div>
  );
});

Select.displayName = 'Select';
