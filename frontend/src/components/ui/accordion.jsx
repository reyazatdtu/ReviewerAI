import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

/**
 * Reusable Accordion Primitive.
 */
export const Accordion = ({ items }) => {
  const [openIndex, setOpenIndex] = useState(null);

  const toggle = (index) => {
    setOpenIndex(openIndex === index ? null : index);
  };

  return (
    <div className="border border-border rounded-md divide-y divide-border bg-card text-card-foreground">
      {items.map((item, index) => {
        const isOpen = openIndex === index;
        return (
          <div key={index} className="w-full">
            <button
              onClick={() => toggle(index)}
              className="flex w-full items-center justify-between p-4 font-medium text-sm text-left hover:bg-accent cursor-pointer"
            >
              <span>{item.title}</span>
              <svg
                className={`h-4 w-4 transform transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
              </svg>
            </button>
            <AnimatePresence initial={false}>
              {isOpen && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="overflow-hidden"
                >
                  <div className="p-4 pt-2 text-sm text-muted-foreground border-t border-border">
                    {item.content}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
};
