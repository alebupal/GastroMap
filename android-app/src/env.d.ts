/// <reference types="vite/client" />

interface RequestInit {
  next?: {
    revalidate?: number | false;
    tags?: string[];
  };
}
