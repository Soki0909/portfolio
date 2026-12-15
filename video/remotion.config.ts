/** 書き出しの設定（`pnpm render`）。H.264・yuv420p は X の推奨に合わせる */
import { Config } from "@remotion/cli/config";

// JPEG のコマだと H.264 がフルレンジ（yuvj420p）になるため、PNG で渡して yuv420p にする
Config.setVideoImageFormat("png");
Config.setCodec("h264");
Config.setCrf(16);
Config.setPixelFormat("yuv420p");
Config.setX264Preset("slow");
Config.setOverwriteOutput(true);
