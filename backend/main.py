from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.responses import JSONResponse

app = FastAPI(title="Pine-Sight Detection API")


@app.get("/")
def health_check():
    return {"status": "ok", "service": "pine-sight-detection"}


@app.post("/")
async def detect(file: UploadFile = File(...)):
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Invalid image file.")

    # Placeholder detection output. Replace with YOLO inference when ready.
    return JSONResponse(
        {
            "detections": [
                {"class": "mealybug", "confidence": 0.9},
                {"class": "mealybug", "confidence": 0.78},
            ]
        }
    )
