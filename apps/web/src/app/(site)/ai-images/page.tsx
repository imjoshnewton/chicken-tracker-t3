import fs from "fs";
import path from "path";
import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";

import { FOCUS_RING } from "../../../components/shell/NavPill";
import { PageIntro, SiteSection } from "../../../components/site/SiteUi";

export const metadata: Metadata = {
  title: "AI Chicken Art Gallery - FlockNerd",
  description:
    "A collection of AI-generated chicken artwork — phone backgrounds featuring chickens, roosters, and farm scenes.",
  openGraph: {
    title: "AI Chicken Art Gallery - FlockNerd",
    description:
      "A collection of AI-generated chicken artwork — phone backgrounds featuring chickens, roosters, and farm scenes.",
    url: "https://flocknerd.com/ai-images",
    siteName: "FlockNerd",
    type: "website",
    images: [
      {
        url: "https://flocknerd.com/og-image.png",
        width: 1200,
        height: 630,
        alt: "FlockNerd — Egg-ceptional Insights",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "AI Chicken Art Gallery - FlockNerd",
    description:
      "A collection of AI-generated chicken artwork — phone backgrounds featuring chickens, roosters, and farm scenes.",
    images: ["https://flocknerd.com/og-image.png"],
    site: "@imjoshnewton",
  },
};

function getAiImages() {
  const dir = path.join(process.cwd(), "public/static/images/ai-chicken-art");
  const files = fs
    .readdirSync(dir)
    .filter((f) => /\.(png|jpg|jpeg|webp)$/i.test(f))
    .sort();
  return files;
}

export default function AiImagesGallery() {
  const images = getAiImages();

  return (
    <SiteSection className="flex flex-col gap-8 pt-10">
      <PageIntro
        label="Gallery"
        title="AI Chicken Art Gallery"
        lead="A collection of AI-generated chicken artwork. Click any image to view it full size."
      />
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-4 sm:grid-cols-[repeat(auto-fill,minmax(200px,1fr))]">
        {images.map((filename, i) => (
          <li key={filename}>
            <Link
              href={`/ai-images/${encodeURIComponent(filename)}`}
              className={`group block overflow-hidden rounded-[20px] bg-hs-surface-muted ${FOCUS_RING}`}
            >
              <Image
                src={`/static/images/ai-chicken-art/${filename}`}
                alt={`AI-generated chicken artwork ${i + 1} of ${images.length}`}
                width={400}
                height={714}
                sizes="(max-width: 640px) 50vw, 240px"
                className="aspect-[51/91] h-auto w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
              />
            </Link>
          </li>
        ))}
      </ul>
    </SiteSection>
  );
}
