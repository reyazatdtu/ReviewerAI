import React from 'react';

/**
 * Reusable Badge Primitive.
 */
export const Badge = ({ children, className = '', variant = 'default', ...props }) => {
  const baseStyles = 'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 select-none';
  
  const variants = {
    default: 'bg-primary text-primary-foreground hover:bg-primary/80',
    secondary: 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
    outline: 'text-foreground border border-border bg-transparent',
    success: 'bg-green-500/10 text-green-500 border border-green-500/25',
    warning: 'bg-yellow-500/10 text-yellow-500 border border-yellow-500/25',
    danger: 'bg-destructive/10 text-destructive border border-destructive/25'
  };

  return (
    <span className={`${baseStyles} ${variants[variant]} ${className}`} {...props}>
      {children}
    </span>
  );
};
