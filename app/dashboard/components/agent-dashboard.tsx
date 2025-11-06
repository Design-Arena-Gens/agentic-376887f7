"use client";

import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { format } from "date-fns";
import { toast } from "sonner";
import {
  Brain,
  CalendarClock,
  CheckCircle2,
  DownloadCloud,
  Instagram,
  Layers,
  Loader2,
  PlaySquare,
  Send,
  Sparkles,
  Target,
  Wand2,
  Youtube,
} from "lucide-react";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Loader } from "@/components/ui/loader";

const generationSchema = z
  .object({
    brandVoice: z.string().min(3, "Describe the brand voice"),
    audience: z.string().min(3, "Audience segment is required"),
    campaignGoal: z.string().min(6, "Campaign goal is required"),
    keywords: z.string().optional().default(""),
    assetUrl: z.string().url("Provide a public asset URL").optional().or(z.literal("")),
    contentType: z
      .enum(["launch", "educational", "community", "behind_the_scenes", "offer"])
      .default("launch"),
    creativeAngle: z.string().optional(),
    guidance: z.string().optional(),
    videoLength: z.number({ invalid_type_error: "Enter seconds" }).min(15).max(600).optional(),
    instagram: z.boolean().default(true),
    youtube: z.boolean().default(true),
  })
  .refine((data) => data.instagram || data.youtube, {
    message: "Select at least one channel",
    path: ["instagram"],
  });

const publishSchema = z
  .object({
    instagramAccessToken: z.string().optional(),
    instagramUserId: z.string().optional(),
    instagramMediaUrl: z.string().url().optional(),
    instagramVideoUrl: z.string().url().optional(),
    instagramShareToFeed: z.boolean().optional(),
    youtubeAccessToken: z.string().optional(),
    youtubeRefreshToken: z.string().optional(),
    youtubeClientId: z.string().optional(),
    youtubeClientSecret: z.string().optional(),
    youtubeVideoUrl: z.string().url().optional(),
    youtubePrivacyStatus: z.enum(["public", "unlisted", "private"]).default("private"),
    youtubePublishAt: z.string().optional(),
    youtubeMimeType: z.string().optional(),
  })
  .superRefine((values, ctx) => {
    if ((values.instagramAccessToken || values.instagramUserId) && (!values.instagramAccessToken || !values.instagramUserId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["instagramAccessToken"],
        message: "Instagram access token and user id are both required",
      });
    }

    if (
      values.youtubeAccessToken &&
      (!values.youtubeClientId || !values.youtubeClientSecret)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["youtubeClientId"],
        message: "YouTube OAuth client credentials are required to use the access token",
      });
    }
  });

type GenerationFormValues = z.infer<typeof generationSchema>;
type PublishFormValues = z.infer<typeof publishSchema>;
type Platform = "instagram" | "youtube";

interface GeneratedContent {
  strategy: {
    headline: string;
    hook: string;
    contentPillars: string[];
    callToAction: string;
    measurementPlan: string[];
    postingSchedule: Array<{
      platform: Platform;
      day: string;
      focus: string;
      format: string;
    }>;
  };
  instagram?: {
    caption: string;
    hashtags: string[];
    carouselSlides: Array<{ title: string; prompt: string }>;
    reelsScript: string;
    storyPrompts: string[];
    cta: string;
  };
  youtube?: {
    title: string;
    description: string;
    script: Array<{ section: string; talkingPoints: string[] }>;
    tags: string[];
    thumbnailPrompt: string;
    hook: string;
    retentionMoments: string[];
  };
  aiAssets: {
    prompts: Array<{ type: string; prompt: string }>;
    brollIdeas: string[];
  };
  seo: {
    keywords: string[];
    title: string;
    metaDescription: string;
  };
}

interface PublishResult {
  platform: Platform;
  status: "success" | "error";
  message: string;
  metadata?: Record<string, unknown>;
}

const defaultGenerated: GeneratedContent = {
  strategy: {
    headline: "",
    hook: "",
    contentPillars: [],
    callToAction: "",
    measurementPlan: [],
    postingSchedule: [],
  },
  aiAssets: { prompts: [], brollIdeas: [] },
  seo: { keywords: [], title: "", metaDescription: "" },
};

export default function AgentDashboard() {
  const [isGenerating, setIsGenerating] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [generated, setGenerated] = useState<GeneratedContent | null>(null);
  const [publishResults, setPublishResults] = useState<PublishResult[]>([]);

  const form = useForm<GenerationFormValues>({
    resolver: zodResolver(generationSchema),
    defaultValues: {
      brandVoice: "Bold, witty, insight-driven",
      audience: "Creators aged 21-35 building a personal brand in tech",
      campaignGoal: "Drive sign-ups for our new AI-powered content repurposing suite",
      keywords: "content automation, ai workflow, repurpose, productivity",
      contentType: "launch",
      creativeAngle: "Agentic workflow that produces omnichannel narratives",
      instagram: true,
      youtube: true,
      guidance: "Highlight how effortless the workflow is and offer a clear CTA",
      videoLength: 90,
      assetUrl: "",
    },
  });

  const publishForm = useForm<PublishFormValues>({
    resolver: zodResolver(publishSchema),
    defaultValues: {
      instagramShareToFeed: true,
      youtubePrivacyStatus: "private",
    },
  });

  const watchInstagram = form.watch("instagram");
  const watchYoutube = form.watch("youtube");

  const selectedPlatforms = useMemo(() => {
    const active: Platform[] = [];
    if (watchInstagram) active.push("instagram");
    if (watchYoutube) active.push("youtube");
    return active;
  }, [watchInstagram, watchYoutube]);

  const handleGenerate = form.handleSubmit(async (values) => {
    setIsGenerating(true);
    setPublishResults([]);
    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandVoice: values.brandVoice,
          audience: values.audience,
          campaignGoal: values.campaignGoal,
          keywords: values.keywords
            ? values.keywords
                .split(",")
                .map((keyword) => keyword.trim())
                .filter(Boolean)
            : [],
          contentType: values.contentType,
          creativeAngle: values.creativeAngle,
          platforms: selectedPlatforms,
          guidance: values.guidance,
          videoLength: values.videoLength,
          assetUrl: values.assetUrl || undefined,
        }),
      });

      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error?.message ?? "Generation failed");
      }

      const payload = (await response.json()) as { result: GeneratedContent };
      setGenerated(payload.result ?? defaultGenerated);
      toast.success("Creative blueprint generated");
    } catch (error) {
      console.error(error);
      toast.error(error instanceof Error ? error.message : "Failed to generate content");
    } finally {
      setIsGenerating(false);
    }
  });

  const handlePublish = publishForm.handleSubmit(async (values) => {
    if (!generated) {
      toast.error("Generate the creative plan before publishing");
      return;
    }

    const activePlatforms = selectedPlatforms.filter((platform) => {
      if (platform === "instagram") {
        return Boolean(values.instagramAccessToken && values.instagramUserId);
      }
      if (platform === "youtube") {
        return Boolean(values.youtubeAccessToken && values.youtubeClientId && values.youtubeClientSecret);
      }
      return false;
    });

    if (!activePlatforms.length) {
      toast.error("Provide credentials for at least one platform");
      return;
    }

    setIsPublishing(true);
    try {
      const response = await fetch("/api/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platforms: activePlatforms,
          content: generated,
          instagram: values.instagramAccessToken
            ? {
                accessToken: values.instagramAccessToken,
                igUserId: values.instagramUserId!,
                caption: generated.instagram?.caption ?? generated.strategy.headline,
                mediaUrl: values.instagramMediaUrl || undefined,
                videoUrl: values.instagramVideoUrl || undefined,
                shareToFeed: values.instagramShareToFeed ?? true,
              }
            : undefined,
          youtube: values.youtubeAccessToken
            ? {
                accessToken: values.youtubeAccessToken,
                refreshToken: values.youtubeRefreshToken || undefined,
                clientId: values.youtubeClientId!,
                clientSecret: values.youtubeClientSecret!,
                title: generated.youtube?.title ?? generated.strategy.headline,
                description: generated.youtube?.description ?? generated.strategy.hook,
                tags: generated.youtube?.tags ?? generated.seo.keywords,
                publishAt: values.youtubePublishAt || undefined,
                privacyStatus: values.youtubePrivacyStatus,
                videoUrl: values.youtubeVideoUrl || undefined,
                mimeType: values.youtubeMimeType || undefined,
              }
            : undefined,
        }),
      });

      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error?.message ?? "Publishing failed");
      }

      const payload = (await response.json()) as { results: PublishResult[] };
      setPublishResults(payload.results);
      const hadError = payload.results.some((result) => result.status === "error");
      if (hadError) {
        toast.error("Publishing completed with issues");
      } else {
        toast.success("Publishing workflow completed");
      }
    } catch (error) {
      console.error(error);
      toast.error(error instanceof Error ? error.message : "Automation failed");
    } finally {
      setIsPublishing(false);
    }
  });

  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-col gap-6 text-center">
        <div className="mx-auto flex max-w-3xl flex-col gap-3">
          <div className="inline-flex items-center justify-center gap-2 self-center rounded-full border border-primary/40 bg-primary/10 px-4 py-1 text-xs font-semibold uppercase tracking-widest text-primary">
            <Sparkles className="h-3.5 w-3.5" />
            Multi-Channel Agentic Producer
          </div>
          <h1 className="text-3xl font-semibold leading-tight text-foreground md:text-5xl">
            Autonomously create & publish Instagram and YouTube campaigns in minutes
          </h1>
          <p className="text-base text-muted-foreground md:text-lg">
            Feed the agent your positioning and let it orchestrate scripts, captions, posting schedules, and direct publishing through Instagram Graph API and YouTube Data API.
          </p>
        </div>
        <div className="grid w-full grid-cols-1 gap-4 text-left sm:grid-cols-3">
          {[{
            icon: Brain,
            label: "Persona aware content",
            value: "Audience-tuned narratives",
          }, {
            icon: Layers,
            label: "Full funnel plan",
            value: "Carousel ▸ Reel ▸ Longform",
          }, {
            icon: CalendarClock,
            label: "Scheduling",
            value: `${format(new Date(), "MMM d, yyyy")}`,
          }].map((item) => (
            <Card key={item.label} className="border border-primary/20 bg-card/80">
              <CardHeader className="flex-row items-center gap-3 pt-5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <item.icon className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle className="text-base font-semibold">{item.value}</CardTitle>
                  <CardDescription>{item.label}</CardDescription>
                </div>
              </CardHeader>
            </Card>
          ))}
        </div>
      </section>

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-11">
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle>Creative Intelligence Brief</CardTitle>
            <CardDescription>
              Captures the intent and constraints for the AI producer. The richer the brief, the smarter the activation.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <form className="space-y-4" onSubmit={handleGenerate}>
              <div className="grid gap-4 md:grid-cols-2">
                <label className="flex flex-col gap-2 text-sm font-medium">
                  Brand Voice
                  <Textarea placeholder="Confident, magnetic, culturally fluent" {...form.register("brandVoice")} />
                </label>
                <label className="flex flex-col gap-2 text-sm font-medium">
                  Audience Snapshot
                  <Textarea placeholder="Creator-educators scaling their influence" {...form.register("audience")} />
                </label>
              </div>

              <label className="flex flex-col gap-2 text-sm font-medium">
                Campaign Goal
                <Textarea placeholder="Drive 300 new sign-ups for the upcoming AI storytelling suite" {...form.register("campaignGoal")} />
              </label>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="flex flex-col gap-2 text-sm font-medium">
                  Strategic Keywords
                  <Input placeholder="automation, ai workflow, repurpose" {...form.register("keywords")} />
                </label>
                <label className="flex flex-col gap-2 text-sm font-medium">
                  Creative Angle
                  <Input placeholder="Show creator → agentic studio transformation" {...form.register("creativeAngle")} />
                </label>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="flex flex-col gap-2 text-sm font-medium">
                  Primary Content Type
                  <select
                    className="h-11 rounded-lg border border-secondary/40 bg-transparent px-3 text-sm"
                    {...form.register("contentType")}
                  >
                    <option value="launch">Launch</option>
                    <option value="educational">Educational</option>
                    <option value="community">Community Story</option>
                    <option value="behind_the_scenes">Behind the scenes</option>
                    <option value="offer">Promotional offer</option>
                  </select>
                </label>
                <label className="flex flex-col gap-2 text-sm font-medium">
                  Video Length Target (seconds)
                  <Input type="number" placeholder="90" {...form.register("videoLength", { valueAsNumber: true })} />
                </label>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="flex flex-col gap-2 text-sm font-medium">
                  Asset URL (optional)
                  <Input placeholder="https://cdn.mysite.com/cover.png" {...form.register("assetUrl")} />
                </label>
                <label className="flex flex-col gap-2 text-sm font-medium">
                  Additional Guidance
                  <Input placeholder="CTA: Start your free 7-day sprint" {...form.register("guidance")} />
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <span className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Channels</span>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" {...form.register("instagram")} />
                  <span className="inline-flex items-center gap-1"><Instagram className="h-4 w-4" /> Instagram</span>
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" {...form.register("youtube")} />
                  <span className="inline-flex items-center gap-1"><Youtube className="h-4 w-4" /> YouTube</span>
                </label>
              </div>

              <Button type="submit" className="w-full" disabled={isGenerating}>
                {isGenerating ? (
                  <span className="flex items-center gap-2">
                    <Loader />
                    Assembling launch plan...
                  </span>
                ) : (
                  <span className="flex items-center justify-center gap-2">
                    <Wand2 className="h-4 w-4" />
                    Generate Agentic Blueprint
                  </span>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5 border border-primary/20 bg-card/80">
          <CardHeader>
            <CardTitle>Automation Credentials</CardTitle>
            <CardDescription>
              Securely provide API tokens to allow automatic publishing. Tokens are never stored—each run is ephemeral.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <form className="space-y-4" onSubmit={handlePublish}>
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-primary">
                  <Instagram className="h-4 w-4" />
                  Instagram Graph API
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  <Input placeholder="Access Token" {...publishForm.register("instagramAccessToken")} />
                  <Input placeholder="Instagram Business User ID" {...publishForm.register("instagramUserId")} />
                  <Input placeholder="Media URL (image)" {...publishForm.register("instagramMediaUrl")} />
                  <Input placeholder="Video URL (Reel)" {...publishForm.register("instagramVideoUrl")} />
                </div>
                <label className="flex items-center gap-2 text-sm text-muted-foreground">
                  <input type="checkbox" {...publishForm.register("instagramShareToFeed")} />
                  Auto-share Reel to Feed
                </label>
              </div>

              <div className="space-y-3 pt-4">
                <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-primary">
                  <Youtube className="h-4 w-4" />
                  YouTube Data API
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  <Input placeholder="OAuth Client ID" {...publishForm.register("youtubeClientId")} />
                  <Input placeholder="OAuth Client Secret" {...publishForm.register("youtubeClientSecret")} />
                  <Input placeholder="Access Token" {...publishForm.register("youtubeAccessToken")} />
                  <Input placeholder="Refresh Token" {...publishForm.register("youtubeRefreshToken")} />
                  <Input placeholder="Video Asset URL" {...publishForm.register("youtubeVideoUrl")} />
                  <Input placeholder="MIME Type (video/mp4)" {...publishForm.register("youtubeMimeType")} />
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  <select className="h-11 rounded-lg border border-secondary/40 bg-transparent px-3 text-sm" {...publishForm.register("youtubePrivacyStatus")}>
                    <option value="public">Public</option>
                    <option value="unlisted">Unlisted</option>
                    <option value="private">Private</option>
                  </select>
                  <Input type="datetime-local" placeholder="Publish At" {...publishForm.register("youtubePublishAt")} />
                </div>
              </div>

              <Button type="submit" className="w-full" disabled={isPublishing}>
                {isPublishing ? (
                  <span className="flex items-center gap-2">
                    <Loader />
                    Triggering publishing agents...
                  </span>
                ) : (
                  <span className="flex items-center justify-center gap-2">
                    <Send className="h-4 w-4" /> Launch to Selected Channels
                  </span>
                )}
              </Button>
            </form>
            {publishResults.length > 0 && (
              <div className="space-y-3 rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm">
                <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-primary">
                  <CheckCircle2 className="h-4 w-4" /> Automation Report
                </h3>
                <div className="space-y-2">
                  {publishResults.map((result) => (
                    <div
                      key={result.platform}
                      className="flex flex-col gap-1 rounded-lg border border-primary/20 bg-background/70 p-3"
                    >
                      <span className="flex items-center gap-2 text-sm font-semibold">
                        {result.platform === "instagram" ? <Instagram className="h-4 w-4" /> : <Youtube className="h-4 w-4" />}
                        {result.platform.toUpperCase()}
                        <Badge variant={result.status === "success" ? "default" : "outline"}>
                          {result.status === "success" ? "Success" : "Error"}
                        </Badge>
                      </span>
                      <p className="text-sm text-muted-foreground">{result.message}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </section>

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Campaign Blueprint</CardTitle>
            <CardDescription>
              High-level strategy derived from your brief—hooks, CTAs, pillars and posting rhythm.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {generated ? (
              <div className="space-y-4 text-sm leading-relaxed">
                <div>
                  <p className="text-xs uppercase text-muted-foreground">Headline</p>
                  <p className="text-base font-semibold text-primary">{generated.strategy.headline}</p>
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground">Hook</p>
                  <p>{generated.strategy.hook}</p>
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground">Content Pillars</p>
                  <ul className="mt-1 space-y-1">
                    {generated.strategy.contentPillars.map((pillar) => (
                      <li key={pillar} className="flex items-start gap-2">
                        <Wand2 className="mt-0.5 h-4 w-4 text-primary" />
                        <span>{pillar}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground">Call to Action</p>
                  <p>{generated.strategy.callToAction}</p>
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground">Measurement Plan</p>
                  <ul className="mt-1 space-y-1">
                    {generated.strategy.measurementPlan.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <Target className="mt-0.5 h-4 w-4 text-primary" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground">Posting Rhythm</p>
                  <ul className="mt-1 space-y-1">
                    {generated.strategy.postingSchedule.map((slot, index) => (
                      <li key={`${slot.platform}-${index}`} className="flex flex-wrap items-center gap-2 rounded-lg border border-primary/10 bg-primary/5 px-3 py-2">
                        <Badge variant="muted">{slot.platform.toUpperCase()}</Badge>
                        <span className="font-medium">{slot.day}</span>
                        <span className="text-muted-foreground">{slot.format}</span>
                        <span className="text-muted-foreground">• {slot.focus}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3 text-center text-sm text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin text-primary" />
                Your strategy map will appear here once generated.
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Channel Playbooks</CardTitle>
            <CardDescription>
              Detailed scripts and captioning optimized for each network including AI production prompts.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {generated ? (
              <div className="space-y-6">
                {generated.instagram && (
                  <div className="space-y-3 rounded-2xl border border-primary/10 bg-primary/5 p-5">
                    <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-primary">
                      <Instagram className="h-4 w-4" /> Instagram Launch Stack
                    </div>
                    <div className="space-y-2 text-sm">
                      <p className="text-xs uppercase text-muted-foreground">Caption</p>
                      <p>{generated.instagram.caption}</p>
                      <p className="text-xs uppercase text-muted-foreground">Hashtags</p>
                      <div className="flex flex-wrap gap-2">
                        {generated.instagram.hashtags.map((tag) => (
                          <Badge key={tag} variant="outline">{tag}</Badge>
                        ))}
                      </div>
                    </div>
                    <div className="space-y-2 text-sm">
                      <p className="text-xs uppercase text-muted-foreground">Carousel Slides</p>
                      <ul className="space-y-2">
                        {generated.instagram.carouselSlides.map((slide) => (
                          <li key={slide.title} className="rounded-xl border border-primary/20 bg-background/80 p-3">
                            <p className="font-semibold">{slide.title}</p>
                            <p className="text-muted-foreground">Prompt: {slide.prompt}</p>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="space-y-2 text-sm">
                      <p className="text-xs uppercase text-muted-foreground">Reel Script</p>
                      <p className="whitespace-pre-wrap leading-relaxed">{generated.instagram.reelsScript}</p>
                    </div>
                    <div className="space-y-2 text-sm">
                      <p className="text-xs uppercase text-muted-foreground">Stories Follow-up</p>
                      <ul className="space-y-1">
                        {generated.instagram.storyPrompts.map((story) => (
                          <li key={story} className="flex items-start gap-2">
                            <PlaySquare className="mt-0.5 h-4 w-4 text-primary" />
                            <span>{story}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}

                {generated.youtube && (
                  <div className="space-y-3 rounded-2xl border border-primary/10 bg-primary/5 p-5">
                    <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-primary">
                      <Youtube className="h-4 w-4" /> YouTube Directors Notes
                    </div>
                    <div className="space-y-2 text-sm">
                      <p className="text-xs uppercase text-muted-foreground">Title</p>
                      <p className="font-semibold">{generated.youtube.title}</p>
                      <p className="text-xs uppercase text-muted-foreground">Description</p>
                      <p className="whitespace-pre-wrap leading-relaxed">{generated.youtube.description}</p>
                      <p className="text-xs uppercase text-muted-foreground">Tags</p>
                      <div className="flex flex-wrap gap-2">
                        {generated.youtube.tags.map((tag) => (
                          <Badge key={tag} variant="outline">{tag}</Badge>
                        ))}
                      </div>
                    </div>
                    <div className="space-y-2 text-sm">
                      <p className="text-xs uppercase text-muted-foreground">Hero Hook</p>
                      <p>{generated.youtube.hook}</p>
                    </div>
                    <div className="space-y-2 text-sm">
                      <p className="text-xs uppercase text-muted-foreground">Narrative Beats</p>
                      <ul className="space-y-2">
                        {generated.youtube.script.map((segment) => (
                          <li key={segment.section} className="rounded-xl border border-primary/20 bg-background/80 p-3">
                            <p className="font-semibold">{segment.section}</p>
                            <ul className="mt-1 list-disc space-y-1 pl-4 text-muted-foreground">
                              {segment.talkingPoints.map((point) => (
                                <li key={point}>{point}</li>
                              ))}
                            </ul>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="space-y-2 text-sm">
                      <p className="text-xs uppercase text-muted-foreground">Retention Moments</p>
                      <ul className="space-y-1">
                        {generated.youtube.retentionMoments.map((item) => (
                          <li key={item} className="flex items-start gap-2">
                            <DownloadCloud className="mt-0.5 h-4 w-4 text-primary" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="space-y-2 text-sm">
                      <p className="text-xs uppercase text-muted-foreground">Thumbnail Prompt</p>
                      <p>{generated.youtube.thumbnailPrompt}</p>
                    </div>
                  </div>
                )}

                <div className="space-y-3 rounded-2xl border border-primary/10 bg-primary/5 p-5">
                  <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-primary">
                    <Brain className="h-4 w-4" /> AI Production Prompts
                  </div>
                  <div className="space-y-2 text-sm">
                    {generated.aiAssets.prompts.map((prompt) => (
                      <div key={`${prompt.type}-${prompt.prompt}`} className="rounded-xl border border-primary/20 bg-background/80 p-3">
                        <p className="font-semibold capitalize">{prompt.type}</p>
                        <p className="text-muted-foreground">{prompt.prompt}</p>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-2 text-sm">
                    <p className="text-xs uppercase text-muted-foreground">B-Roll Ideas</p>
                    <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
                      {generated.aiAssets.brollIdeas.map((idea) => (
                        <li key={idea}>{idea}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3 text-center text-sm text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin text-primary" />
                Generate a brief to unlock tailored channel playbooks.
              </div>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
