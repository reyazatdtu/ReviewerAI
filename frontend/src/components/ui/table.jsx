import React from 'react';

/**
 * Reusable Table Primitive.
 */
export const Table = ({ headers = [], children, className = '' }) => {
  return (
    <div className="w-full overflow-x-auto rounded-md border border-border bg-card text-card-foreground">
      <table className={`w-full caption-bottom text-sm ${className}`}>
        <thead className="border-b border-border bg-muted/50">
          <tr>
            {headers.map((h, index) => (
              <th key={index} className="h-10 px-4 text-left align-middle font-medium text-muted-foreground select-none">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {children}
        </tbody>
      </table>
    </div>
  );
};

export const TableRow = ({ children, className = '', ...props }) => (
  <tr className={`hover:bg-muted/30 transition-colors ${className}`} {...props}>
    {children}
  </tr>
);

export const TableCell = ({ children, className = '', ...props }) => (
  <td className={`p-4 align-middle ${className}`} {...props}>
    {children}
  </td>
);
