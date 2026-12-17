import type { Metadata } from "next";

import { getAllPosts } from "@lib/blog";
import { blogSeo, pageMetadata } from "@lib/seo";

import { PageIntro, PostCard, SignUpBand, SiteSection } from "../../../components/site/SiteUi";
import { SIGN_UP_HREF } from "../../../lib/site/nav";

export const metadata: Metadata = pageMetadata(blogSeo);

export default function BlogIndex() {
  const posts = getAllPosts();

  return (
    <SiteSection className="flex flex-col gap-8 pt-10">
      <PageIntro
        label="Blog"
        title="Backyard chicken keeping blog"
        lead="Tips and guides on keeping backyard chickens and tracking egg production, from the chicken keeper who makes FlockNerd, an egg and flock tracker."
      />
      <div className="flex flex-wrap gap-4">
        {posts.map((post, i) => (
          <PostCard key={post.slug} post={post} headingLevel="h2" featured={i === 0} />
        ))}
      </div>
      <SignUpBand title="Track your own flock" line="Log today's eggs and see how your birds are laying." href={SIGN_UP_HREF} />
    </SiteSection>
  );
}
