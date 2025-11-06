import { NextResponse } from "next/server";
import OpenAI from "openai";
import { z } from "zod";

const bodySchema = z.object({
  brandVoice: z.string().min(3),
  audience: z.string().min(3),
  campaignGoal: z.string().min(3),
  keywords: z.array(z.string()).default([]),
  contentType: z.string().default("launch"),
  creativeAngle: z.string().optional(),
  platforms: z.array(z.enum(["instagram", "youtube"])).min(1),
  guidance: z.string().optional(),
  videoLength: z.number().optional(),
  assetUrl: z.string().optional(),
});

const resultSchema = z.object({
  strategy: z.object({
    headline: z.string(),
    hook: z.string(),
    contentPillars: z.array(z.string()),
    callToAction: z.string(),
    measurementPlan: z.array(z.string()),
    postingSchedule: z.array(
      z.object({
        platform: z.enum(["instagram", "youtube"]),
        day: z.string(),
        focus: z.string(),
        format: z.string(),
      })
    ),
  }),
  instagram: z
    .object({
      caption: z.string(),
      hashtags: z.array(z.string()),
      carouselSlides: z.array(z.object({ title: z.string(), prompt: z.string() })),
      reelsScript: z.string(),
      storyPrompts: z.array(z.string()),
      cta: z.string(),
    })
    .optional(),
  youtube: z
    .object({
      title: z.string(),
      description: z.string(),
      script: z.array(z.object({ section: z.string(), talkingPoints: z.array(z.string()) })),
      tags: z.array(z.string()),
      thumbnailPrompt: z.string(),
      hook: z.string(),
      retentionMoments: z.array(z.string()),
    })
    .optional(),
  aiAssets: z.object({
    prompts: z.array(z.object({ type: z.string(), prompt: z.string() })),
    brollIdeas: z.array(z.string()),
  }),
  seo: z.object({
    keywords: z.array(z.string()),
    title: z.string(),
    metaDescription: z.string(),
  }),
});

const schemaDefinition = {
  strategy: {
    headline: "string",
    hook: "string",
    contentPillars: ["string"],
    callToAction: "string",
    measurementPlan: ["string"],
    postingSchedule: [
      {
        platform: "instagram | youtube",
        day: "string",
        focus: "string",
        format: "string",
      },
    ],
  },
  instagram: {
    caption: "string",
    hashtags: ["string"],
    carouselSlides: [
      {
        title: "string",
        prompt: "string",
      },
    ],
    reelsScript: "string",
    storyPrompts: ["string"],
    cta: "string",
  },
  youtube: {
    title: "string",
    description: "string",
    script: [
      {
        section: "string",
        talkingPoints: ["string"],
      },
    ],
    tags: ["string"],
    thumbnailPrompt: "string",
    hook: "string",
    retentionMoments: ["string"],
  },
  aiAssets: {
    prompts: [
      {
        type: "string",
        prompt: "string",
      },
    ],
    brollIdeas: ["string"],
  },
  seo: {
    keywords: ["string"],
    title: "string",
    metaDescription: "string",
  },
};

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    if (!process.env.OPENAI_API_KEY) {
      return NextResponse.json({ message: "OPENAI_API_KEY is not configured" }, { status: 500 });
    }

    const json = await request.json();
    const body = bodySchema.parse(json);

    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const model = process.env.OPENAI_MODEL ?? "gpt-4o-mini";

    const prompt = `You are an agentic content director crafting synchronized Instagram and YouTube campaigns. Build a launch blueprint tailored to the provided inputs.
Return **ONLY** valid JSON that matches the schema. No markdown, no commentary.`;

    const response = await openai.chat.completions.create({
      model,
      temperature: 0.7,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            "You are an elite social strategist that outputs structured JSON ready for automation. Ensure copy is concise, punchy, and metrics-driven.",
        },
        {
          role: "user",
          content: [
            {
              type: "text",
              text: `${prompt}\nInputs:${JSON.stringify(body, null, 2)}\nSchema:${JSON.stringify(schemaDefinition, null, 2)}`,
            },
          ],
        },
      ],
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error("Model returned empty response");
    }

    let parsed;
    try {
      parsed = JSON.parse(content);
    } catch (error) {
      console.error("JSON parse error", error, content);
      throw new Error("Model response was not valid JSON");
    }

    const result = resultSchema.parse(parsed);
    return NextResponse.json({ result });
  } catch (error) {
    console.error("/api/generate error", error);
    if (error instanceof z.ZodError) {
      return NextResponse.json({ message: error.message }, { status: 422 });
    }
    return NextResponse.json({ message: (error as Error).message ?? "Unexpected error" }, { status: 500 });
  }
}
