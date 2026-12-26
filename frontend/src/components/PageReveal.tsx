"use client";

import React from "react";
import { motion, type MotionStyle } from "framer-motion";

interface PageRevealProps {
  children: React.ReactNode;
  className?: string;
  style?: MotionStyle;
  delay?: number;
}

export function PageReveal({ children, className = "", style, delay = 0 }: PageRevealProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.42, delay, ease: [0.22, 1, 0.36, 1] }}
      className={className}
      style={style}
    >
      {children}
    </motion.div>
  );
}
