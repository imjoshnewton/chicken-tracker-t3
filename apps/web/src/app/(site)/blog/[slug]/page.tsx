import { notFound } from "next/navigation";
import { MDXRemote } from "next-mdx-remote/rsc";
import Image from "next/image";
import Link from "next/link";
import { getAllPosts, getPostBySlug } from "@lib/blog";
import type { Metadata } from "next";

import { COLOR_TRANSITION, FOCUS_RING } from "../../../../components/shell/NavPill";
import { PostCard, SITE_PROSE, SignUpBand, SiteSection } from "../../../../components/site/SiteUi";
import { SIGN_UP_HREF } from "../../../../lib/site/nav";
import { formatPostDate, summaryOpensBody } from "../../../../lib/site/posts";

interface Props {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
  const posts = getAllPosts();
  return posts.map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const post = getPostBySlug(slug);
  if (!post) return {};

  const ogImage =
    post.images && post.images.length > 0
      ? `https://flocknerd.com${post.images[0]}`
      : "https://flocknerd.com/og-image.png";

  return {
    title: { absolute: `${post.title} | FlockNerd` },
    alternates: { canonical: `https://flocknerd.com/blog/${slug}` },
    description: post.summary,
    openGraph: {
      title: post.title,
      description: post.summary,
      url: `https://flocknerd.com/blog/${slug}`,
      siteName: "FlockNerd",
      type: "article",
      publishedTime: post.date,
      tags: post.tags,
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: post.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: post.title,
      description: post.summary,
      images: [ogImage],
      site: "@imjoshnewton",
    },
  };
}

const mdxComponents: Record<string, React.ComponentType<any>> = {
  img: (props: { src?: string; alt?: string; className?: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={props.src} className="rounded-3xl" alt={props.alt || ""} />
  ),
  // Styled by SITE_PROSE: teal, underlined, with a focus ring.
  a: (props: { href?: string; children?: React.ReactNode; className?: string }) => (
    <a href={props.href}>{props.children}</a>
  ),
};

function BackArrow() {
  return (
    <svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M19 12H5M11 6l-6 6 6 6" />
    </svg>
  );
}

export default async function BlogPost({ params }: Props) {
  const { slug } = await params;
  const post = getPostBySlug(slug);
  if (!post) notFound();

  const hero = post.images?.[0];
  const showLead = Boolean(post.summary) && !summaryOpensBody(post.content, post.summary);
  const more = getAllPosts()
    .filter((p) => p.slug !== post.slug)
    .slice(0, 3);

  return (
    <SiteSection className="pt-10">
      <article className="mx-auto flex max-w-[720px] flex-col gap-5">
        <Link
          href="/blog"
          className={`inline-flex h-11 items-center gap-1.5 self-start rounded-lg text-[0.9375rem] font-semibold text-hs-primary hover:text-hs-text ${FOCUS_RING} ${COLOR_TRANSITION}`}
        >
          <BackArrow />
          All posts
        </Link>
        <header className="flex flex-col gap-5">
          {post.tags.length > 0 ? (
            <ul className="flex flex-wrap gap-2" aria-label="Tags">
              {post.tags.map((tag) => (
                <li key={tag} className="rounded-[14px] bg-hs-surface-muted px-3 py-1 text-[0.8125rem] font-semibold text-hs-primary">
                  {tag}
                </li>
              ))}
            </ul>
          ) : null}
          <h1 className="font-display text-[clamp(32px,6vw,46px)] font-extrabold leading-[1.13] tracking-[-0.015em] text-hs-primary">
            {post.title}
          </h1>
          <p className="text-[0.9375rem] text-hs-text-muted">
            <time dateTime={post.date}>{formatPostDate(post.date)}</time> · {post.readingTime} · by Josh
          </p>
        </header>
        {hero ? (
          <div className="relative aspect-[16/9] overflow-hidden rounded-[28px] bg-hs-surface-muted">
            <Image src={hero} alt="" fill priority sizes="(max-width: 760px) 100vw, 720px" className="object-cover" />
          </div>
        ) : null}
        {showLead ? <p className="text-[1.3125rem] font-medium leading-[33px] text-hs-text-accent">{post.summary}</p> : null}
        <div className={SITE_PROSE}>
          <MDXRemote source={post.content} components={mdxComponents} />
        </div>
        <div className="mt-4 border-t border-hs-border pt-6">
          <SignUpBand title="See your own flock's numbers" line="Log eggs each day and FlockNerd shows you the trend." href={SIGN_UP_HREF} />
        </div>
      </article>

      {more.length > 0 ? (
        <section className="mt-14 flex flex-col gap-5" aria-labelledby="more-posts">
          <h2 id="more-posts" className="font-display text-[clamp(22px,5vw,32px)] font-extrabold leading-[1.15] tracking-[-0.01em] text-hs-primary">
            More from the blog
          </h2>
          <div className="flex flex-wrap gap-4">
            {more.map((p) => (
              <PostCard key={p.slug} post={p} />
            ))}
          </div>
        </section>
      ) : null}
    </SiteSection>
  );
}
