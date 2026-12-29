package controller

import (
	"net/http"
	"strconv"
	"time"

	"www.abc-ai.cn/FastToken/common"
	"www.abc-ai.cn/FastToken/i18n"
	"www.abc-ai.cn/FastToken/model"

	"github.com/gin-gonic/gin"
)

// GetBalance returns the balance and usage statistics for the authenticated user.
func GetBalance(c *gin.Context) {
	userId := c.GetInt("id")
	user, err := userRepo().GetByID(userId, false)
	if err != nil {
		common.ApiError(c, err)
		return
	}

	// Calculate balance (quota is in 1/1000000 USD units)
	remainingQuota := user.Quota - user.UsedQuota
	balanceUsd := float64(remainingQuota) / 1000000.0
	consumedUsd := float64(user.UsedQuota) / 1000000.0

	// Get usage statistics for the last 24 hours
	now := time.Now().Unix()
	startTime := now - 86400 // 24 hours ago

	stats, err := model.SumUsedQuota(0, startTime, now, "", user.Username, "", 0, "")
	if err != nil {
		common.SysError("failed to get usage stats: " + err.Error())
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": i18n.Msg(c, ""),
		"data": gin.H{
			"balance_usd":      balanceUsd,
			"consumed_usd":     consumedUsd,
			"remaining_usd":    balanceUsd,
			"quota":            user.Quota,
			"used_quota":       user.UsedQuota,
			"request_count":    user.RequestCount,
			"last_24h_quota":   stats.Quota,
			"last_24h_rpm":     stats.Rpm,
			"last_24h_tpm":     stats.Tpm,
			"last_sync":        time.Now().Format(time.RFC3339),
		},
	})
}

// GetUsage returns detailed usage statistics for the authenticated user.
func GetUsage(c *gin.Context) {
	userId := c.GetInt("id")
	user, err := userRepo().GetByID(userId, false)
	if err != nil {
		common.ApiError(c, err)
		return
	}

	// Get time range from query params (default: last 7 days)
	days := 7
	if d := c.Query("days"); d != "" {
		if parsed, err := strconv.Atoi(d); err == nil && parsed > 0 {
			days = parsed
		}
	}

	now := time.Now().Unix()
	startTime := now - int64(days*86400)

	stats, err := model.SumUsedQuota(0, startTime, now, "", user.Username, "", 0, "")
	if err != nil {
		common.ApiError(c, err)
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": i18n.Msg(c, ""),
		"data": gin.H{
			"total_quota":    stats.Quota,
			"rpm":            stats.Rpm,
			"tpm":            stats.Tpm,
			"period_days":    days,
			"start_time":     startTime,
			"end_time":       now,
			"last_sync":      time.Now().Format(time.RFC3339),
		},
	})
}
