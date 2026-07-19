import React from 'react';

/**
 * Reusable Input Primitive.
 */
export const Input = React.forwardRef(({ className = '', error = '', ...props }, ref) => {
  return (
    <div className="w-full">
      <input
        ref={ref}
        className={`flex h-10 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${
          error ? 'border-destructive focus-visible:ring-destructive' : ''
        } ${className}`}
        {...props}
      />
      {error && <span className="text-xs text-destructive mt-1 block">{error}</span>}
    </div>
  );
});

Input.displayName = 'Input';
