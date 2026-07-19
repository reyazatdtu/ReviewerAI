import React from 'react';
import { AlertCircle } from 'lucide-react';
import { Button } from './button.jsx';

/**
 * Reusable ErrorState Primitive.
 */
export const ErrorState = ({
  title = 'An error occurred',
  description = 'Failed to load details from the backend server.',
  onRetry
}) => {
  return (
    <div className="flex flex-col items-center justify-center p-8 text-center border border-destructive/20 rounded-lg bg-destructive/5 text-foreground max-w-lg mx-auto">
      <div className="p-3 bg-destructive/10 rounded-full mb-4">
        <AlertCircle className="h-10 w-10 text-destructive" />
      </div>
      <h3 className="text-sm font-semibold select-none">{title}</h3>
      <p className="text-xs text-muted-foreground mt-1 mb-4 select-none">
        {description}
      </p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry} className="hover:bg-destructive/10 border-destructive/25 text-destructive hover:text-destructive">
          Try Again
        </Button>
      )}
    </div>
  );
};
