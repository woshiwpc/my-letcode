# 部署到 GitHub Pages

这个网站是纯静态页面，可以免费部署到 GitHub Pages。

## 最简单的上传方式

1. 登录 GitHub。
2. 新建仓库，名字可以叫 `my-letcode`。
3. 上传本文件夹里的所有文件：
   - `index.html`
   - `styles.css`
   - `app.js`
   - `data.js`
   - `.nojekyll`
   - `README.md`
4. 打开仓库的 `Settings -> Pages`。
5. `Build and deployment` 选择：
   - Source: `Deploy from a branch`
   - Branch: `main`
   - Folder: `/root`
6. 保存后等待一两分钟。

生成的网址一般是：

```text
https://你的GitHub用户名.github.io/my-letcode/
```

## 如果你想绑定自己的域名

需要先拥有一个域名，然后在 GitHub Pages 里填 `Custom domain`。  
仓库根目录还需要一个 `CNAME` 文件，里面只写你的域名，例如：

```text
letcode.example.com
```

然后去域名服务商那里配置 DNS。
