FROM python:3.10-slim

WORKDIR /app

# Dependencias del sistema para TensorFlow y sentence-transformers
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    curl \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt ./

RUN pip install --no-cache-dir -r requirements.txt

COPY . .

ENV TF_CPP_MIN_LOG_LEVEL=2

CMD ["python", "train.py"]
