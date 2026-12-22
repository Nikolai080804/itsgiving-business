# Models

Made by Google for MediaPipe, downloaded unchanged on 2026-12-22, licence Apache 2.0
(see `extension/node_modules/@mediapipe/tasks-vision/LICENSE`, copied into every build).

| File | What it finds | From |
|---|---|---|
| `gesture_recognizer.task` | hands and hand shapes | https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/latest/gesture_recognizer.task |
| `selfie_segmenter.tflite` | which pixels are the person | https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite |

`face_landmarker.task` and `pose_landmarker_lite.task` come from the original project and lie in
`models/` at the top of the repository.

`SHA256SUMS` holds the checksum of all four. The build stops when a file differs. After a wanted
change, write the new sum into that file.
