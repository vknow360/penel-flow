import { AppError } from "../utils/errors.js";

export const errorHandler = (err, req, res, next) => {
    let error = { ...err }

    if (!error.isOperational) {
        error = new AppError("Something went wrong", 500);
    }

    res.status(error.statusCode).json({
        status: error.statusCode,
        message: error.message,
        stack: error.stack
    })
}