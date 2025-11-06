import { NextResponse } from "next/server";
import { z } from "zod";
import { google } from "googleapis";
import { Readable } from "stream";

export const runtime = "nodejs";

const publishSchema = z.object({
  platforms: z.array(z.enum(["instagram", "youtube"])).nonempty(),
  content: z.any(),
  instagram: z
    .object({
      accessToken: z.string().min(8),
      igUserId: z.string().min(1),
      caption: z.string().min(3),
      mediaUrl: z.string().url().optional(),
      videoUrl: z.string().url().optional(),
      shareToFeed: z.boolean().optional(),
    })
    .optional(),
  youtube: z
    .object({
      accessToken: z.string().min(8),
      refreshToken: z.string().optional(),
      clientId: z.string().min(6),
      clientSecret: z.string().min(6),
      title: z.string().min(3),
      description: z.string().min(3),
      tags: z.array(z.string()).optional(),
      privacyStatus: z.enum(["public", "private", "unlisted"]).default("private"),
      publishAt: z.string().optional(),
      videoUrl: z.string().url(),
      mimeType: z.string().optional(),
    })
    .optional(),
});

type PublishPayload = z.infer<typeof publishSchema>;

type PublishResult = {
  platform: "instagram" | "youtube";
  status: "success" | "error";
  message: string;
  metadata?: Record<string, unknown>;
};

function bufferToStream(buffer: Buffer) {
  return new Readable({
    read() {
      this.push(buffer);
      this.push(null);
    },
  });
}

async function publishToInstagram(payload: NonNullable<PublishPayload["instagram"]>): Promise<PublishResult> {
  const graphVersion = process.env.META_GRAPH_VERSION ?? "v20.0";
  const baseUrl = `https://graph.facebook.com/${graphVersion}`;

  try {
    const params = new URLSearchParams({
      access_token: payload.accessToken,
      caption: payload.caption,
    });

    if (payload.videoUrl) {
      params.append("media_type", "REELS");
      params.append("video_url", payload.videoUrl);
      if (payload.shareToFeed) {
        params.append("share_to_feed", payload.shareToFeed ? "true" : "false");
      }
    } else if (payload.mediaUrl) {
      params.append("image_url", payload.mediaUrl);
    } else {
      return {
        platform: "instagram",
        status: "error",
        message: "Provide either mediaUrl or videoUrl for Instagram publishing",
      };
    }

    const creationRes = await fetch(`${baseUrl}/${payload.igUserId}/media`, {
      method: "POST",
      body: params,
    });

    const creationJson = await creationRes.json();
    if (!creationRes.ok) {
      console.error("Instagram media create error", creationJson);
      return {
        platform: "instagram",
        status: "error",
        message: creationJson?.error?.message ?? "Failed to create Instagram media container",
      };
    }

    const publishParams = new URLSearchParams({
      access_token: payload.accessToken,
      creation_id: creationJson.id,
    });

    const publishRes = await fetch(`${baseUrl}/${payload.igUserId}/media_publish`, {
      method: "POST",
      body: publishParams,
    });

    const publishJson = await publishRes.json();
    if (!publishRes.ok) {
      console.error("Instagram publish error", publishJson);
      return {
        platform: "instagram",
        status: "error",
        message: publishJson?.error?.message ?? "Failed to publish media to Instagram",
      };
    }

    return {
      platform: "instagram",
      status: "success",
      message: "Instagram publishing triggered successfully",
      metadata: {
        publishId: publishJson?.id,
        creationId: creationJson?.id,
      },
    };
  } catch (error) {
    console.error("Instagram publishing error", error);
    return {
      platform: "instagram",
      status: "error",
      message: error instanceof Error ? error.message : "Unknown Instagram publishing error",
    };
  }
}

async function publishToYouTube(payload: NonNullable<PublishPayload["youtube"]>): Promise<PublishResult> {
  try {
    const response = await fetch(payload.videoUrl);
    if (!response.ok) {
      return {
        platform: "youtube",
        status: "error",
        message: `Failed to download video asset (${response.status})`,
      };
    }

    const arrayBuffer = await response.arrayBuffer();
    const videoBuffer = Buffer.from(arrayBuffer);

    const oauth2Client = new google.auth.OAuth2(payload.clientId, payload.clientSecret);
    oauth2Client.setCredentials({
      access_token: payload.accessToken,
      refresh_token: payload.refreshToken,
    });

    const youtube = google.youtube({ version: "v3", auth: oauth2Client });

    const mediaBody = bufferToStream(videoBuffer);

    const insertResponse = await youtube.videos.insert({
      part: ["snippet", "status"],
      requestBody: {
        snippet: {
          title: payload.title,
          description: payload.description,
          tags: payload.tags,
        },
        status: {
          privacyStatus: payload.privacyStatus,
          publishAt: payload.publishAt,
        },
      },
      media: {
        mimeType: payload.mimeType ?? "video/mp4",
        body: mediaBody,
      },
    });

    return {
      platform: "youtube",
      status: "success",
      message: "YouTube upload created",
      metadata: {
        videoId: insertResponse.data.id,
        uploadStatus: insertResponse.data.status?.uploadStatus,
      },
    };
  } catch (error) {
    console.error("YouTube publishing error", error);
    return {
      platform: "youtube",
      status: "error",
      message: error instanceof Error ? error.message : "Unknown YouTube publishing error",
    };
  }
}

export async function POST(request: Request) {
  try {
    const json = await request.json();
    const payload = publishSchema.parse(json);

    const results: PublishResult[] = [];

    if (payload.platforms.includes("instagram")) {
      if (!payload.instagram) {
        results.push({
          platform: "instagram",
          status: "error",
          message: "Instagram credentials missing",
        });
      } else {
        results.push(await publishToInstagram(payload.instagram));
      }
    }

    if (payload.platforms.includes("youtube")) {
      if (!payload.youtube) {
        results.push({
          platform: "youtube",
          status: "error",
          message: "YouTube credentials missing",
        });
      } else {
        results.push(await publishToYouTube(payload.youtube));
      }
    }

    return NextResponse.json({ results });
  } catch (error) {
    console.error("/api/publish error", error);
    if (error instanceof z.ZodError) {
      return NextResponse.json({ message: error.message }, { status: 422 });
    }
    return NextResponse.json({ message: (error as Error).message ?? "Unexpected error" }, { status: 500 });
  }
}
