import mainEntranceAsset from "@/assets/ait-main-entrance.png.asset.json";
import adminBlockAsset from "@/assets/ait-admin-block.png.asset.json";
import bgs1Asset from "@/assets/ait-bgs-1.jpg.asset.json";
import bgs2Asset from "@/assets/ait-bgs-2.png.asset.json";
import dBlockAsset from "@/assets/ait-d-block.jpg.asset.json";
import type { ReferencePhoto } from "@/lib/visual-recognition";

/**
 * Authentic AIT Chikkamagaluru reference photographs extracted from the user's
 * uploaded campus photo collection, pre-indexed with 60D color/edge/structure descriptors.
 */
export const INITIAL_AIT_REFERENCE_PHOTOS: ReferencePhoto[] = [
  {
    id: "ait-ref-main-entrance",
    locationId: "main-entrance",
    locationName: "AIT Main Entrance Gate",
    caption: "Adichunchanagiri Institute of Technology entrance arch",
    thumbnailDataUrl: mainEntranceAsset.url,
    descriptor: {
      colorGrid: [
        0.5793, 0.6159, 0.5362, 0.7184, 0.6924, 0.6011, 0.7531, 0.7086, 0.6317, 0.7955, 0.7922, 0.7823,
        0.248, 0.3016, 0.1898, 0.3067, 0.3499, 0.2416, 0.4634, 0.51, 0.4122, 0.5003, 0.5161, 0.3818,
        0.2865, 0.336, 0.2635, 0.4818, 0.4665, 0.3739, 0.4809, 0.4551, 0.3215, 0.3237, 0.3432, 0.271,
      ],
      edgeOrientation: [0.474, 0.1761, 0.2343, 0.384, 0.4215, 0.2472, 0.23, 0.5003],
      structureGrid: [
        0.1667, 0.2398, 0.227, 0.3133, -0.1365, -0.0696, 0.1104, 0.1426,
        -0.268, -0.2077, -0.166, -0.1115, -0.1598, 0.0309, 0.0496, -0.1612,
      ],
    },
    addedAt: "2026-12-04T08:50:00Z",
  },
  {
    id: "ait-ref-admin-block",
    locationId: "admin-block",
    locationName: "Administrative Block",
    caption: "Administrative Block main portico & stone steps",
    thumbnailDataUrl: adminBlockAsset.url,
    descriptor: {
      colorGrid: [
        0.0882, 0.4762, 0.8192, 0.2378, 0.5517, 0.8171, 0.2714, 0.5779, 0.8241, 0.2031, 0.5433, 0.8187,
        0.4144, 0.4227, 0.3115, 0.4819, 0.4866, 0.4029, 0.5473, 0.5459, 0.4146, 0.5772, 0.5645, 0.1912,
        0.3477, 0.3226, 0.2968, 0.661, 0.5773, 0.4631, 0.5826, 0.5317, 0.2913, 0.5798, 0.534, 0.0554,
      ],
      edgeOrientation: [0.2532, 0.3254, 0.3258, 0.5365, 0.4066, 0.3449, 0.2918, 0.2581],
      structureGrid: [
        -0.1041, -0.0109, 0.0224, -0.0031, 0.0458, -0.0093, 0.0638, -0.001,
        -0.1788, 0.0615, 0.024, 0.1327, -0.1657, 0.1147, 0.062, -0.0541,
      ],
    },
    addedAt: "2026-12-04T08:50:00Z",
  },
  {
    id: "ait-ref-bgs-1",
    locationId: "bgs-1",
    locationName: "BGS-1 Block",
    caption: "BGS Block-I (AI & ML and HRD) along central avenue",
    thumbnailDataUrl: bgs1Asset.url,
    descriptor: {
      colorGrid: [
        0.145, 0.5573, 0.865, 0.3698, 0.6377, 0.9145, 0.3904, 0.5761, 0.7742, 0.2428, 0.2382, 0.1989,
        0.2758, 0.429, 0.5778, 0.3843, 0.5351, 0.6637, 0.474, 0.6048, 0.673, 0.3223, 0.3228, 0.251,
        0.5158, 0.485, 0.4511, 0.6337, 0.5924, 0.556, 0.6785, 0.6285, 0.5781, 0.5201, 0.4844, 0.4471,
      ],
      edgeOrientation: [0.1659, 0.1649, 0.2781, 0.6713, 0.4841, 0.3423, 0.2203, 0.1313],
      structureGrid: [
        -0.0386, 0.0935, 0.0594, -0.2503, -0.0058, 0.1076, 0.1249, -0.1891,
        -0.164, -0.0339, 0.062, -0.1358, 0.0718, 0.1424, 0.1433, 0.0127,
      ],
    },
    addedAt: "2026-12-04T08:50:00Z",
  },
  {
    id: "ait-ref-bgs-2",
    locationId: "bgs-2",
    locationName: "BGS-2 Block",
    caption: "BGS Block-II (PG Dept. of Management Studies / MBA)",
    thumbnailDataUrl: bgs2Asset.url,
    descriptor: {
      colorGrid: [
        0.8686, 0.8557, 0.8553, 0.8594, 0.8441, 0.8373, 0.872, 0.8658, 0.8699, 0.7402, 0.7392, 0.727,
        0.7098, 0.5625, 0.3502, 0.7271, 0.5497, 0.3256, 0.7562, 0.5616, 0.3123, 0.7525, 0.5668, 0.3562,
        0.5463, 0.4903, 0.2563, 0.5872, 0.5611, 0.2846, 0.6987, 0.6755, 0.3951, 0.7306, 0.6716, 0.3642,
      ],
      edgeOrientation: [0.1343, 0.1333, 0.2114, 0.4541, 0.7799, 0.2649, 0.1424, 0.1209],
      structureGrid: [
        0.2067, 0.2112, 0.2142, 0.033, 0.0032, -0.0246, 0.0175, 0.0395,
        -0.1631, -0.1388, -0.1224, -0.0978, -0.1456, -0.093, 0.0423, 0.0176,
      ],
    },
    addedAt: "2026-12-04T08:50:00Z",
  },
  {
    id: "ait-ref-d-block",
    locationId: "d-block",
    locationName: "D-Block",
    caption: "D-Block facade (ECE, EEE & CSE departments)",
    thumbnailDataUrl: dBlockAsset.url,
    descriptor: {
      colorGrid: [
        0.606, 0.5727, 0.5919, 0.5764, 0.5173, 0.4971, 0.7256, 0.6991, 0.6967, 0.8714, 0.8587, 0.8539,
        0.5816, 0.5815, 0.4961, 0.5491, 0.5174, 0.4432, 0.5486, 0.5115, 0.3971, 0.5831, 0.5425, 0.4562,
        0.5436, 0.6219, 0.1657, 0.5148, 0.612, 0.2055, 0.5361, 0.613, 0.319, 0.5717, 0.63, 0.3449,
      ],
      edgeOrientation: [0.1157, 0.0875, 0.1284, 0.3286, 0.8757, 0.2482, 0.1057, 0.122],
      structureGrid: [
        -0.0103, -0.0298, 0.1556, 0.3643, -0.0071, -0.0639, -0.002, 0.0088,
        -0.0129, -0.0717, -0.1257, -0.0955, -0.049, -0.0678, -0.0143, 0.0213,
      ],
    },
    addedAt: "2026-12-04T08:50:00Z",
  },
];

export function getLandmarkPhotoUrl(
  locationId: string,
  photos: ReferencePhoto[] = INITIAL_AIT_REFERENCE_PHOTOS,
): string | undefined {
  return photos.find((p) => p.locationId === locationId)?.thumbnailDataUrl;
}