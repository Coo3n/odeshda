# Pose model

`pose_landmarker_full.task` is the body tracking model for Live movement and for the guided body photo.
`src/pose/poseLandmarker.ts` loads it.

- Made by Google, for MediaPipe Pose Landmarker. It is not our own work.
- Licence: Apache 2.0, see <https://www.apache.org/licenses/LICENSE-2.0>.
- Model page: <https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker#models>
- Downloaded on 5 December 2026 from
  <https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task>
- SHA-256: `4eaa5eb7a98365221087693fcc286334cf0858e2eb6e15b506aa4a7ecdcec4ad`

Google offers three sizes: lite, full and heavy. To use another one, download it from the model page, put it in
this folder, and change the import in `src/pose/poseLandmarker.ts`.
