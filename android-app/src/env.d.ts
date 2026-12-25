declare module "*.MD?raw" {
  const content: string;
  export default content;
}

declare module "*.md?raw" {
  const content: string;
  export default content;
}

interface RequestInit {
  next?: {
    revalidate?: number | false;
    tags?: string[];
  };
}
