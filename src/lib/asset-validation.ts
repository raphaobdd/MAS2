import { isIP } from "node:net";
import { z } from "zod";
import { assetTypes, criticalities, environments } from "./asset-options";

export { assetTypes, criticalities, environments } from "./asset-options";

function validHost(value: string) {
  return (
    value.length <= 253 &&
    /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(
      value,
    )
  );
}

export function validIdentifier(
  type: (typeof assetTypes)[number],
  value: string,
) {
  if (type === "IP Address") return isIP(value) !== 0;
  if (type === "Network") {
    const [address, prefix, extra] = value.split("/");
    const family = isIP(address);
    return (
      !extra &&
      family !== 0 &&
      /^(0|[1-9][0-9]{0,2})$/.test(prefix ?? "") &&
      Number(prefix) <= (family === 4 ? 32 : 128)
    );
  }
  if (type === "Domain" || type === "Server") return validHost(value);
  if (type === "Web Application" || type === "API" || type === "Repository") {
    try {
      const url = new URL(value);
      return (
        url.protocol === "https:" &&
        !!url.hostname &&
        !url.username &&
        !url.password &&
        !url.hash
      );
    } catch {
      return false;
    }
  }
  return /^[a-zA-Z0-9][a-zA-Z0-9_./:@-]{2,254}$/.test(value);
}

export const assetInput = z
  .object({
    name: z.string().trim().min(1).max(200),
    type: z.enum(assetTypes),
    identifier: z.string().trim().min(1).max(255),
    description: z.string().trim().max(5000).default(""),
    environment: z.enum(environments),
    criticality: z.enum(criticalities),
    tags: z.array(z.string().trim().min(1).max(32)).max(20).default([]),
    status: z.enum(["Pending", "Monitored"]).default("Pending"),
  })
  .refine((value) => validIdentifier(value.type, value.identifier), {
    path: ["identifier"],
    message: "Invalid identifier for asset type",
  });

export const assetPatch = z
  .object({
    name: z.string().trim().min(1).max(200).optional(),
    type: z.enum(assetTypes).optional(),
    identifier: z.string().trim().min(1).max(255).optional(),
    description: z.string().trim().max(5000).optional(),
    environment: z.enum(environments).optional(),
    criticality: z.enum(criticalities).optional(),
    tags: z.array(z.string().trim().min(1).max(32)).max(20).optional(),
    status: z.enum(["Pending", "Monitored"]).optional(),
    archived: z.literal(true).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "No changes provided",
  });
