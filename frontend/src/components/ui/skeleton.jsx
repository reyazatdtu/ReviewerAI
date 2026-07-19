import React from 'react';

/**
 * Reusable Skeleton Loader Primitive.
 */
export const Skeleton = ({ className = '', ...props }) => {
  return (
    <div
      className={`animate-pulse rounded-md bg-muted/65 ${className}`}
      {...props}
    />
  );
};
