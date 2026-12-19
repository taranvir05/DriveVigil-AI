// Face tracking with MediaPipe FaceLandmarker (web version of the Face Mesh used in the minor project).
// It finds 478 face points per face. We keep only the driver's face (chosen by seat side or by size).
import { FaceLandmarker, FilesetResolver, type NormalizedLandmark } from '@mediapipe/tasks-vision'
import { CONFIG } from './config'
import type { DriverSeat } from './settings'

// Model files are served from our own app (public/models) so it works fully offline (no CDN fallback).
const LOCAL_WASM = '/models/wasm'
const LOCAL_MODEL = '/models/face_landmarker.task'

export type DriverFace = {
  landmarks: NormalizedLandmark[] // 478 points, x/y between 0 and 1
  matrix: number[] | null // 4x4 head transformation matrix (used for head pose in Phase 2)
  numFaces: number // how many faces were found (logged for driver-selection accuracy)
  noseX: number // x of the chosen face's nose point (0–1, not mirrored)
  allNoseX: number[] // nose x of every face found
}

// Checks whether the browser supports WebAssembly SIMD (required by vision_wasm_internal.wasm).
// Note: vision_wasm_nosimd_internal.wasm is not currently present in app/public/models/wasm.
function supportsWasmSimd(): boolean {
  try {
    return typeof WebAssembly === 'object' && WebAssembly.validate(
      new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]),
    )
  } catch {
    return false
  }
}

async function createLandmarker(wasmPath: string, modelPath: string, delegate: 'GPU' | 'CPU') {
  const fileset = await FilesetResolver.forVisionTasks(wasmPath)
  return FaceLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: modelPath, delegate },
    runningMode: 'VIDEO',
    numFaces: CONFIG.MAX_FACES,
    outputFacialTransformationMatrixes: true,
  })
}

// Load the face model strictly from local files. Tries: local GPU -> local CPU.
// No remote CDN fallback is used.
export async function loadFaceTracker(): Promise<FaceLandmarker> {
  const simdHint = supportsWasmSimd()
    ? ''
    : ' This browser does not support WebAssembly SIMD, and local non-SIMD file /models/wasm/vision_wasm_nosimd_internal.wasm is missing.'

  const attempts: ['GPU' | 'CPU'][] = [['GPU'], ['CPU']]

  let lastError: unknown
  for (const [delegate] of attempts) {
    try {
      return await createLandmarker(LOCAL_WASM, LOCAL_MODEL, delegate)
    } catch (error) {
      lastError = error
      console.warn(`Local FaceLandmarker failed (${LOCAL_WASM}, ${delegate}), trying next option`, error)
    }
  }

  const detail = lastError instanceof Error ? lastError.message : String(lastError)
  throw new Error(
    `Could not load local MediaPipe face model (${LOCAL_MODEL}) or WASM files (${LOCAL_WASM}).${simdHint} Verify the local files exist in app/public/models/. Details: ${detail}`,
  )
}

// Area of the box around a face (all values are normalised 0–1).
function faceArea(landmarks: NormalizedLandmark[]): number {
  const xs = landmarks.map((p) => p.x)
  const ys = landmarks.map((p) => p.y)
  return (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys))
}

// Which of the detected faces is the driver?
// - 'auto': the LARGEST face = closest to the camera.
// - 'left' / 'right': the driver's seat, like the minor project's LEFT/RIGHT choice (it used the nose x position).
//   The screen shows the camera MIRRORED (like a selfie), so the driver's seat side is the side of the screen
//   their face is on. MediaPipe gets the un-mirrored frame, so a face on the RIGHT of the screen has the
//   SMALLEST x, and a face on the LEFT of the screen has the LARGEST x.
export function pickDriverIndex(faces: NormalizedLandmark[][], seat: DriverSeat): number {
  const NOSE = 1 // same nose point as the minor project
  let best = 0
  for (let i = 1; i < faces.length; i++) {
    const better =
      seat === 'right'
        ? faces[i][NOSE].x < faces[best][NOSE].x
        : seat === 'left'
          ? faces[i][NOSE].x > faces[best][NOSE].x
          : faceArea(faces[i]) > faceArea(faces[best])
    if (better) best = i
  }
  return best
}

// Run detection on the current video frame and return only the driver's face (or null).
export function detectDriverFace(
  tracker: FaceLandmarker,
  video: HTMLVideoElement,
  timestampMs: number,
  seat: DriverSeat,
): DriverFace | null {
  const result = tracker.detectForVideo(video, timestampMs)
  const faces = result.faceLandmarks
  if (faces.length === 0) return null

  const driverIndex = pickDriverIndex(faces, seat)

  return {
    landmarks: faces[driverIndex],
    matrix: result.facialTransformationMatrixes?.[driverIndex]?.data ?? null,
    numFaces: faces.length,
    noseX: faces[driverIndex][1].x, // point 1 = nose (same point as pickDriverIndex)
    allNoseX: faces.map((f) => f[1].x),
  }
}

// Test sessions with a passenger (Final plan Step 6): is the followed face the one on the driver's side?
// Same rule as pickDriverIndex: the right seat = the smallest nose x, the left seat = the largest.
export function isSeatSideFace(face: DriverFace, seat: 'left' | 'right'): boolean {
  const target = seat === 'right' ? Math.min(...face.allNoseX) : Math.max(...face.allNoseX)
  return face.noseX === target
}

// Average brightness of the camera picture, 0 (black) to 255 (white) (Final plan Step 8).
// The frame is drawn very small (32 x 24 pixels), which is enough for an average and very fast.
let brightnessCanvas: HTMLCanvasElement | null = null
export function frameBrightness(video: HTMLVideoElement): number | null {
  brightnessCanvas ??= document.createElement('canvas')
  brightnessCanvas.width = 32
  brightnessCanvas.height = 24
  const context = brightnessCanvas.getContext('2d', { willReadFrequently: true })
  if (!context) return null
  context.drawImage(video, 0, 0, 32, 24)
  const pixels = context.getImageData(0, 0, 32, 24).data // r, g, b, a, r, g, b, a, ...
  let sum = 0
  for (let i = 0; i < pixels.length; i += 4) sum += 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2]
  return sum / (pixels.length / 4)
}

