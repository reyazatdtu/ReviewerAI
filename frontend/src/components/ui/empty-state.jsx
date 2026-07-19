import React from 'react';
import { FolderOpen } from 'lucide-react';

/**
 * Reusable EmptyState Primitive.
 */
export const EmptyState = ({ 
  title = 'No records found', 
  description = 'There is currently nothing to display.', 
  icon = <FolderOpen className="h-10 w-10 text-muted-foreground" />,
  action
}) => {
  return (
    <div className="flex flex-col items-center justify-center p-8 text-center border border-dashed border-border rounded-lg bg-card/40 text-card-foreground">
      <div className="p-3 bg-muted/40 rounded-full mb-4">
        {icon}
      </div>
      <h3 className="text-sm font-semibold select-none">{title}</h3>
      <p className="text-xs text-muted-foreground mt-1 max-w-sm mb-4 select-none">
        {description}
      </p>
      {action}
    </div>
  );
};
