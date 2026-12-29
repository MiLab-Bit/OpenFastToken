package controller

import (
	"bytes"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"www.abc-ai.cn/FastToken/common"
	"www.abc-ai.cn/FastToken/i18n"
	"www.abc-ai.cn/FastToken/model"

	"github.com/gin-gonic/gin"
)

const maxAvatarSize = 2 << 20 // 2MB

// UploadAvatar stores a profile image for the authenticated user and saves its URL.
func UploadAvatar(c *gin.Context) {
	userId := c.GetInt("id")
	if userId == 0 {
		common.ApiErrorI18n(c, i18n.MsgInvalidParams)
		return
	}

	file, err := c.FormFile("file")
	if err != nil {
		c.JSON(http.StatusOK, gin.H{"success": false, "message": i18n.Msg(c, "未找到上传文件")})
		return
	}
	if file.Size == 0 || file.Size > maxAvatarSize {
		c.JSON(http.StatusOK, gin.H{"success": false, "message": i18n.Msg(c, "头像文件大小需在 2MB 以内")})
		return
	}

	ext := strings.ToLower(filepath.Ext(file.Filename))
	allowed := map[string]bool{".jpg": true, ".jpeg": true, ".png": true, ".webp": true}
	if !allowed[ext] {
		c.JSON(http.StatusOK, gin.H{"success": false, "message": i18n.Msg(c, "仅支持 jpg/png/webp 格式的图片")})
		return
	}

	// Verify image magic bytes to reject disguised files.
	src, err := file.Open()
	if err != nil {
		c.JSON(http.StatusOK, gin.H{"success": false, "message": i18n.Msg(c, "读取文件失败")})
		return
	}
	head := make([]byte, 12)
	n, _ := src.Read(head)
	_ = src.Close()
	if !validAvatarSignature(head[:n], ext) {
		c.JSON(http.StatusOK, gin.H{"success": false, "message": i18n.Msg(c, "图片内容无效")})
		return
	}

	uploadDir := filepath.Join("uploads", "avatars")
	if err := os.MkdirAll(uploadDir, 0o755); err != nil {
		c.JSON(http.StatusOK, gin.H{"success": false, "message": i18n.Msg(c, "创建上传目录失败")})
		return
	}
	newName := fmt.Sprintf("%d_%d%s", userId, time.Now().Unix(), ext)
	dst := filepath.Join(uploadDir, newName)
	if err := c.SaveUploadedFile(file, dst); err != nil {
		c.JSON(http.StatusOK, gin.H{"success": false, "message": i18n.Msg(c, "保存文件失败")})
		return
	}

	url := "/uploads/avatars/" + newName
	if err := model.UpdateUserAvatar(userId, url); err != nil {
		_ = os.Remove(dst)
		common.ApiError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    gin.H{"url": url},
	})
}

// DeleteAvatar clears the current user's avatar.
func DeleteAvatar(c *gin.Context) {
	userId := c.GetInt("id")
	if userId == 0 {
		common.ApiErrorI18n(c, i18n.MsgInvalidParams)
		return
	}
	if err := model.UpdateUserAvatar(userId, ""); err != nil {
		common.ApiError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true})
}

func validAvatarSignature(head []byte, ext string) bool {
	switch ext {
	case ".jpg", ".jpeg":
		return len(head) >= 3 && bytes.Equal(head[:3], []byte{0xff, 0xd8, 0xff})
	case ".png":
		return len(head) >= 8 && bytes.Equal(head[:8], []byte{0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a})
	case ".webp":
		return len(head) >= 12 && bytes.Equal(head[:4], []byte("RIFF")) && bytes.Equal(head[8:12], []byte("WEBP"))
	}
	return false
}
