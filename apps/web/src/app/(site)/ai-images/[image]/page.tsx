import fs from "fs";
import path from "path";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { COLOR_TRANSITION, FOCUS_RING } from "../../../../components/shell/NavPill";
import { PILL_PRIMARY, SiteSection } from "../../../../components/site/SiteUi";

interface Props {
  params: Promise<{ image: string }>;
}

function getAiImages() {
  const dir = path.join(process.cwd(), "public/static/images/ai-chicken-art");
  return fs
    .readdirSync(dir)
    .filter((f) => /\.(png|jpg|jpeg|webp)$/i.test(f))
    .sort();
}

export async function generateStaticParams() {
  const images = getAiImages();
  return images.map((filename) => ({ image: encodeURIComponent(filename) }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { image } = await params;
  const filename = decodeURIComponent(image);

  return {
    title: `AI Chicken Art - FlockNerd`,
    description: "AI-generated chicken artwork from FlockNerd",
    openGraph: {
      title: "AI Chicken Art - FlockNerd",
      description: "AI-generated chicken artwork from FlockNerd",
      images: [
        {
          url: `https://flocknerd.com/static/images/ai-chicken-art/${filename}`,
          alt: "AI-generated chicken artwork",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      images: [
        `https://flocknerd.com/static/images/ai-chicken-art/${filename}`,
      ],
      site: "@imjoshnewton",
    },
  };
}

export default async function AiImagePage({ params }: Props) {
  const { image } = await params;
  const filename = decodeURIComponent(image);
  const images = getAiImages();

  if (!images.includes(filename)) notFound();

  const number = images.indexOf(filename) + 1;
  const src = `/static/images/ai-chicken-art/${filename}`;

  return (
    <SiteSection className="flex flex-col items-center gap-5 pt-6">
      <Link
        href="/ai-images"
        className={`inline-flex h-11 items-center gap-1.5 self-start rounded-lg text-[0.9375rem] font-semibold text-hs-primary hover:text-hs-text ${FOCUS_RING} ${COLOR_TRANSITION}`}
      >
        <svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M19 12H5M11 6l-6 6 6 6" />
        </svg>
        Back to Gallery
      </Link>
      <h1 className="sr-only">AI chicken artwork {number} of {images.length}</h1>
      <Image
        src={src}
        alt="AI-generated chicken artwork"
        // Every file is 51:91; the CSS width matches loading.tsx so the skeleton and image are the same box.
        width={600}
        height={1071}
        className="aspect-[51/91] h-auto w-[min(600px,100%,calc(80vh*51/91))] rounded-[28px]"
        priority
      />
      <a href={src} download className={PILL_PRIMARY}>
        Download
      </a>
    </SiteSection>
  );
}
