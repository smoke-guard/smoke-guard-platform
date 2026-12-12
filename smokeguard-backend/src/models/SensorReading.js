export class SensorReading {
  constructor({id, device_id, temp, humidity, pressure, gas_res, pm1, pm2_5, pm10, prediction, confidence, created_at,
  }) {
    this.id = Number(id);
    this.deviceId = device_id;
    this.temp = temp;
    this.humidity = humidity;
    this.pressure = pressure;
    this.gasRes = gas_res;
    this.pm1 = pm1;
    this.pm25 = pm2_5;
    this.pm10 = pm10;
    this.prediction = prediction;
    this.confidence = confidence;
    this.createdAt = created_at;
  }
}